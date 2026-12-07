use super::{Event, GroupId, Room, Sink, UserId, emit};
use crate::geometry::{ZoneKey, distance, zone_of};

pub struct Group {
    pub id: GroupId,
    /// In joining order.
    pub users: Vec<UserId>,
    pub x: f64,
    pub y: f64,
    pub locked: bool,
    /// The space the members join for audio/video.
    pub space_name: String,
    zone: ZoneKey,
    announced: GroupDescriptor,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub(super) struct GroupDescriptor {
    group_size: usize,
    locked: bool,
    user_ids: Vec<UserId>,
}

impl GroupDescriptor {
    pub(super) fn from_group(group: &Group) -> Self {
        Self { group_size: group.users.len(), locked: group.locked, user_ids: group.users.clone() }
    }

    pub(super) fn differs_beyond_position(&self, newer: &Self) -> bool {
        self.group_size != newer.group_size || self.locked != newer.locked || self.user_ids != newer.user_ids
    }
}

impl Room {
    pub(super) fn refresh_group_descriptor(&mut self, id: GroupId) -> bool {
        let group = self.groups.get_mut(&id).expect("group exists");
        let newer = GroupDescriptor::from_group(group);
        let changed = group.announced.differs_beyond_position(&newer);
        group.announced = newer;
        changed
    }

    /// lockGroupPromptMessage: a locked bubble takes nobody in; those who see its zone are told.
    pub fn lock_group(&mut self, id: UserId, lock: bool, sink: &mut impl Sink) {
        let Some(g) = self.users.get(&id).and_then(|u| u.group) else { return };
        let zone = {
            let Some(group) = self.groups.get_mut(&g) else { return };
            group.locked = lock;
            group.zone
        };
        if !self.refresh_group_descriptor(g) {
            return;
        }
        let to: Vec<UserId> = self.watchers(zone).collect();
        emit(sink, &to, Event::GroupUpdated(&self.groups[&g]));
    }

    /// The members of the user's bubble, the user included.
    pub fn group_members(&self, id: UserId) -> Vec<UserId> {
        self.users
            .get(&id)
            .and_then(|u| u.group)
            .and_then(|g| self.groups.get(&g))
            .map_or_else(Vec::new, |g| g.users.clone())
    }

    // ---------------------------------------------------------------- zones

    pub(super) fn silent(&self, id: UserId) -> bool {
        self.users[&id].appearance.availability.is_silent()
    }

    /// GameRoom.updateUserGroup, without the follow mode.
    pub(super) fn update_user_group(&mut self, id: UserId, sink: &mut impl Sink) {
        if self.silent(id) {
            return;
        }
        match self.users[&id].group {
            None => {
                if self.users[&id].position.moving {
                    return;
                }
                match self.closest_available(id) {
                    Some(Closest::Group(g)) => self.group_join(g, id, sink),
                    Some(Closest::User(other)) => self.create_group(vec![id, other], sink),
                    None => {}
                }
            }
            Some(g) => {
                let center = self.group_center(g);
                let radius = self.config.group_radius;
                let kicked_out_someone =
                    self.groups[&g].users.iter().any(|u| distance(self.users[u].xy(), center) > radius);
                if kicked_out_someone && distance(self.users[&id].xy(), center) > radius {
                    self.leave_group(id, sink);
                }
            }
        }
        if let Some(g) = self.users[&id].group {
            self.group_update_position(g, sink);
            self.search_for_nearby_users(g, sink);
        }
    }

    fn closest_available(&self, id: UserId) -> Option<Closest> {
        let me = self.users[&id].xy();
        let mut best = self.config.minimum_distance.max(self.config.group_radius);
        let mut found = None;
        for other in self.user_grid.query_circle(me.0, me.1, self.config.minimum_distance) {
            let u = &self.users[&other];
            if other == id || u.group.is_some() || u.appearance.availability.is_silent() {
                continue;
            }
            let d = distance(me, u.xy());
            if d <= best && d <= self.config.minimum_distance {
                best = d;
                found = Some(Closest::User(other));
            }
        }
        for g in self.group_grid.query_circle(me.0, me.1, self.config.group_radius) {
            let group = &self.groups[&g];
            if group.users.len() >= self.config.max_per_group || group.locked {
                continue;
            }
            let d = distance(me, (group.x, group.y));
            if d <= best && d <= self.config.group_radius {
                best = d;
                found = Some(Closest::Group(g));
            }
        }
        found
    }

    pub(super) fn group_center(&self, g: GroupId) -> (f64, f64) {
        let users = &self.groups[&g].users;
        let n = users.len() as f64;
        let (sx, sy) = users.iter().fold((0.0, 0.0), |(sx, sy), u| {
            let (x, y) = self.users[u].xy();
            (sx + x, sy + y)
        });
        (sx / n, sy / n)
    }

    pub(super) fn create_group(&mut self, members: Vec<UserId>, sink: &mut impl Sink) {
        self.next_group_id += 1;
        self.groups_created += 1;
        let id = self.next_group_id;
        let space_name = format!("{}#{}#{}", self.url, id, self.clock.now_ms());
        self.groups.insert(
            id,
            Group {
                id,
                users: Vec::new(),
                x: 0.0,
                y: 0.0,
                locked: false,
                space_name,
                zone: ZoneKey { i: 0, j: 0 },
                announced: GroupDescriptor { group_size: 0, locked: false, user_ids: Vec::new() },
            },
        );
        // The group has no position yet: unlike a later join, nobody is told about its members now (the back's
        // groupUsersUpdate went to a NaN zone). GroupUpdated below carries them.
        for u in members {
            self.groups.get_mut(&id).expect("just inserted").users.push(u);
            self.users.get_mut(&u).expect("member exists").group = Some(id);
            emit(sink, &[u], Event::JoinGroupSpace(&self.groups[&id]));
        }
        let (x, y) = self.group_center(id);
        let zone = zone_of(x, y);
        let group = self.groups.get_mut(&id).expect("just inserted");
        (group.x, group.y, group.zone) = (x, y, zone);
        self.group_grid.set(id, x, y);
        self.zones.entry(zone).or_default().groups.insert(id);
        self.refresh_group_descriptor(id);
        let to: Vec<UserId> = self.watchers(zone).collect();
        emit(sink, &to, Event::GroupUpdated(&self.groups[&id]));
    }

    pub(super) fn group_join(&mut self, g: GroupId, id: UserId, sink: &mut impl Sink) {
        let group = self.groups.get_mut(&g).expect("group exists");
        group.users.push(id);
        group.announced.user_ids = group.users.clone();
        self.users.get_mut(&id).expect("user exists").group = Some(g);
        let group = &self.groups[&g];
        emit(sink, &[id], Event::JoinGroupSpace(group));
        let to: Vec<UserId> = self.watchers(group.zone).collect();
        emit(sink, &to, Event::GroupUsersUpdated(group));
    }

    /// Group.leave: `destroying` is set while the group empties itself.
    pub(super) fn group_leave(&mut self, g: GroupId, id: UserId, destroying: bool, sink: &mut impl Sink) {
        self.groups.get_mut(&g).expect("group exists").users.retain(|u| *u != id);
        self.users.get_mut(&id).expect("user exists").group = None;
        if !self.groups[&g].users.is_empty() {
            self.group_update_position(g, sink);
        }
        emit(sink, &[id], Event::LeaveGroupSpace(&self.groups[&g].space_name));
        if !destroying {
            let group = self.groups.get_mut(&g).expect("group exists");
            group.announced.user_ids = group.users.clone();
            let zone = group.zone;
            let to: Vec<UserId> = self.watchers(zone).collect();
            emit(sink, &to, Event::GroupUsersUpdated(&self.groups[&g]));
        }
    }

    /// GameRoom.leaveGroup: a bubble of one is destroyed.
    pub(super) fn leave_group(&mut self, id: UserId, sink: &mut impl Sink) {
        let Some(g) = self.users[&id].group else { return };
        self.group_leave(g, id, false, sink);
        if self.groups[&g].users.len() <= 1 {
            let zone = self.groups[&g].zone;
            if let Some(z) = self.zones.get_mut(&zone) {
                z.groups.remove(&g);
            }
            let to: Vec<UserId> = self.watchers(zone).collect();
            emit(sink, &to, Event::GroupDeleted(g));
            for u in self.groups[&g].users.clone() {
                self.group_leave(g, u, true, sink);
            }
            self.groups.remove(&g);
            self.group_grid.remove(g);
            self.release_zone(zone);
        } else {
            self.group_update_position(g, sink);
        }
    }

    pub(super) fn group_update_position(&mut self, g: GroupId, sink: &mut impl Sink) {
        let (x, y) = self.group_center(g);
        let new_zone = zone_of(x, y);
        let group = self.groups.get_mut(&g).expect("group exists");
        let old_zone = group.zone;
        (group.x, group.y, group.zone) = (x, y, new_zone);
        self.group_grid.set(g, x, y);
        let descriptor_changed = self.refresh_group_descriptor(g);
        if new_zone != old_zone {
            if let Some(z) = self.zones.get_mut(&old_zone) {
                z.groups.remove(&g);
            }
            self.zones.entry(new_zone).or_default().groups.insert(g);
            let gone: Vec<UserId> = self.watchers(old_zone).filter(|w| !self.is_watching(*w, new_zone)).collect();
            emit(sink, &gone, Event::GroupDeleted(g));
            self.release_zone(old_zone);
        }
        if new_zone != old_zone || descriptor_changed {
            let to: Vec<UserId> = self.watchers(new_zone).collect();
            emit(sink, &to, Event::GroupUpdated(&self.groups[&g]));
        }
    }

    /// Group.searchForNearbyUsers. The back searched the 3x3 zones around zone (i/320, j/320), i.e. always
    /// around the top-left corner of the map (a unit mix-up); this searches the players actually around the
    /// bubble.
    pub(super) fn search_for_nearby_users(&mut self, g: GroupId, sink: &mut impl Sink) {
        if self.groups[&g].locked {
            return;
        }
        let (x, y) = (self.groups[&g].x, self.groups[&g].y);
        for u in self.user_grid.query_circle(x, y, self.config.group_radius) {
            if self.groups[&g].users.len() >= self.config.max_per_group {
                return;
            }
            let user = &self.users[&u];
            if user.appearance.availability.is_silent() || user.group.is_some() || user.position.moving {
                continue;
            }
            let center = (self.groups[&g].x, self.groups[&g].y);
            if distance(user.xy(), center) < self.config.group_radius {
                self.group_join(g, u, sink);
                self.group_update_position(g, sink);
            }
        }
    }
}

enum Closest {
    User(UserId),
    Group(GroupId),
}

#[cfg(test)]
mod group_descriptor_tests {
    use super::*;

    #[test]
    pub(super) fn group_descriptor_checks_size_lock_and_ordered_user_ids() {
        let original = GroupDescriptor { group_size: 2, locked: false, user_ids: vec![4, 7] };
        assert!(!original.differs_beyond_position(&original));
        assert!(original.differs_beyond_position(&GroupDescriptor { group_size: 3, ..original.clone() }));
        assert!(original.differs_beyond_position(&GroupDescriptor { locked: true, ..original.clone() }));
        assert!(original.differs_beyond_position(&GroupDescriptor { user_ids: vec![7, 4], ..original }));
    }
}
