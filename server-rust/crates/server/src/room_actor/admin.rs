//! What the admin and the Room API ask of a room: listening, bans, refresh, messages, lists.

use super::*;

impl RoomActor {
    pub(super) async fn admin(&mut self, cmd: RoomCmd) {
        use pb::server_to_client_message::Message as Top;
        match cmd {
            RoomCmd::Api(cmd) => match cmd {
                RoomApiCmd::Read { name, reply } => {
                    let _ = reply.send(self.room_vars.get(&name).map(str::to_owned));
                }
                RoomApiCmd::Save { name, value, reply } => {
                    let saved = set_variable(
                        &mut self.room_vars,
                        &self.app,
                        &self.url,
                        &self.sessions,
                        &mut self.var_listeners,
                        Writer::RoomApi,
                        &name,
                        &value,
                    );
                    let _ = reply.send(saved.map_err(|e| e.to_string()));
                }
                RoomApiCmd::ListenVariable { name, tx } => self.var_listeners.add(name, tx),
                RoomApiCmd::ListenEvent { name, tx } => self.event_listeners.add(name, tx),
            },
            RoomCmd::AdminListen { tx, overflow } => {
                let snapshot = self.sessions.values().map(|s| {
                    let name = s
                        .user_id()
                        .and_then(|id| self.room.user(id))
                        .map(|u| u.profile.name.clone())
                        .unwrap_or_default();
                    member_join(&s.info, &name, &self.url)
                });
                if send_admin_events(&tx, &overflow, snapshot) {
                    self.admins.push(AdminListener { tx, overflow });
                }
            }
            RoomCmd::AdminBan { uuid, reason } => {
                for id in self.room.ids_of(&uuid) {
                    let changes = self.variables.moved(self.room.position_of(id), None);
                    send_follow(self.follows.left(id), &self.sessions);
                    self.room.leave(id, &mut Fanout::new(&mut self.sessions));
                    Fanout::new(&mut self.sessions).variables(changes);
                    if let Some(s) = self.sessions.remove(&id) {
                        dec_room_gauge(&METRICS.nb_clients_per_room, &self.url);
                        tell_admins(
                            &mut self.admins,
                            &serde_json::json!({"type": "MemberLeave", "data": {"uuid": s.info.user_uuid}}).to_string(),
                        );
                        s.push(wire::direct(Top::BanUserMessage(pb::BanUserMessage {
                            r#type: "banned".into(),
                            message: reason.clone(),
                        })));
                        s.end_after_queued();
                    }
                }
            }
            RoomCmd::Refresh => self.refresh().await,
            RoomCmd::AdminMessage(message) => {
                let frame = wire::direct(Top::SendUserMessage(message));
                Fanout::new(&mut self.sessions).each_all(&frame);
            }
            RoomCmd::Group(reply) => {
                let _ = reply.send(self.details["group"].as_str().filter(|g| !g.is_empty()).map(str::to_owned));
            }
            RoomCmd::Users(reply) => {
                let users = self
                    .sessions
                    .iter()
                    .map(|(id, s)| WorldUser {
                        uuid: s.info.user_uuid.clone(),
                        name: self.room.user(*id).map(|u| u.profile.name.clone()).unwrap_or_default(),
                        ip: s.info.ip_address.clone(),
                    })
                    .collect();
                let _ = reply.send((self.url.clone(), users));
            }
            RoomCmd::WorldFull => {
                Fanout::new(&mut self.sessions)
                    .each_all(&wire::direct(Top::WorldFullWarningMessage(pb::WorldFullWarningMessage {})));
            }
            RoomCmd::ExternalModule(m) => {
                let Some(uuid) = m.recipient_uuid.clone() else { return };
                let frame = wire::direct(Top::ExternalModuleMessage(m));
                for id in self.room.ids_of(&uuid) {
                    if let Some(s) = self.sessions.get(&id) {
                        s.push(frame.clone());
                    }
                }
            }
            RoomCmd::Describe { reply } => {
                let _ = reply.send((self.url.clone(), self.sessions.len()));
            }
            _ => {}
        }
    }

    async fn refresh(&mut self) {
        let details = room_map::details(&self.app, &self.url).await;
        let previous = room_map::map_ref(&self.app, &self.url, &self.details);
        let next = room_map::map_ref(&self.app, &self.url, &details);
        let same_map = match (&previous, &next) {
            (Some(old), Some(new)) => old.path == new.path && old.lock == new.lock,
            (None, None) => true,
            _ => false,
        };
        self.details = details;
        self.version += 1;

        if same_map {
            if self.map.is_some() {
                self.drain_map().await;
                let outcomes = self.map.as_mut().map_or_else(Vec::new, |map| map.submit(Pending::Load));
                deliver(outcomes, &self.map, &mut self.variables, &self.room, &mut self.sessions, &self.url);
                loop {
                    let done = MapFile::next_done(&mut self.map).await;
                    if matches!(done, Done::Loaded { .. }) {
                        let outcomes = self.map.as_mut().map_or_else(Vec::new, |map| map.finish(done));
                        debug_assert!(outcomes.iter().any(|outcome| matches!(outcome, Outcome::Reloaded)));
                        break;
                    }
                    let outcomes = self.map.as_mut().map_or_else(Vec::new, |map| map.finish(done));
                    deliver(outcomes, &self.map, &mut self.variables, &self.room, &mut self.sessions, &self.url);
                }
            }
        } else {
            self.drain_map().await;
            drop(self.map.take());
            if let Some(map_ref) = next {
                let dir = self.details["wamUrl"]
                    .as_str()
                    .map(|url| crate::map_storage::world_folder(&self.app.config, url))
                    .unwrap_or_default();
                self.map = Some(
                    MapFile::open(
                        self.app.storage.clone(),
                        map_ref,
                        dir,
                        resource_url::ResourceUrl::new(self.app.clone()),
                    )
                    .await,
                );
            }
        }

        self.reload_metadata().await;
        self.fanout_refresh();
    }

    async fn drain_map(&mut self) {
        loop {
            let outcomes = self.map.as_mut().map_or_else(Vec::new, MapFile::pump);
            deliver(outcomes, &self.map, &mut self.variables, &self.room, &mut self.sessions, &self.url);
            if !self.map.as_ref().is_some_and(|map| !map.io.is_empty()) {
                break;
            }
            let done = MapFile::next_done(&mut self.map).await;
            let outcomes = self.map.as_mut().map_or_else(Vec::new, |map| map.finish(done));
            deliver(outcomes, &self.map, &mut self.variables, &self.room, &mut self.sessions, &self.url);
        }
    }

    async fn reload_metadata(&mut self) {
        let defs = room_map::variable_defs_from_details(
            &self.app,
            &self.details,
            self.map.as_ref().and_then(|map| Some((map.rel.as_str(), map.wam.as_ref()?))),
        )
        .await;
        self.map_warning = defs.as_ref().err().copied();
        self.room_vars.reload(defs.ok());
        let areas = self.map.as_ref().and_then(|map| map.wam.as_ref()).map(Wam::areas).unwrap_or(&[]);
        let changes = self.variables.track(areas, self.room.positions());
        Fanout::new(&mut self.sessions).variables(changes);
    }

    fn fanout_refresh(&mut self) {
        use pb::server_to_client_message::Message as Top;
        let frame = wire::direct(Top::RefreshRoomMessage(pb::RefreshRoomMessage {
            room_id: self.url.clone(),
            version_number: self.version,
            time_to_refresh: None,
        }));
        Fanout::new(&mut self.sessions).each_all(&frame);
    }
}
