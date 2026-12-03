<script lang="ts">
    import { LL } from "../../../../i18n/i18n-svelte";
    import { ENABLE_OPENID } from "../../../Enum/EnvironmentVariable";
    import { profileAvailable, SubMenusInterface, userIsConnected } from "../../../Stores/MenuStore";
    import { logout, nameIsEditable, openUpstreamMenu } from "../stores/generalSettings";
    import { closePreferences } from "../stores/preferencesStore";
    import { openCompanionEditor, openNameEditor, openWokaEditor } from "../stores/gameCommands";
    import LeaveRow from "./LeaveRow.svelte";
    import PrefRow from "./PrefRow.svelte";
    import PrefSection from "./PrefSection.svelte";

    let t = $derived($LL.konclui.preferences.profile);
    let leave = $derived($LL.konclui.preferences.leave);
    // An OpenID name policy can force the account's name: then there is no name to edit (ProfileMenuContent.svelte).
    const nameShown = nameIsEditable();

    /** Closes the dialog, then opens the editor: each editor is a screen of its own, and the row asked before this. */
    function leaveFor(open: () => void): () => void {
        return () => {
            closePreferences();
            open();
        };
    }
</script>

<PrefSection title={t.you()}>
    {#if nameShown}
        <LeaveRow
            title={t.name()}
            hint={t.nameHint()}
            reason={leave.reasonName()}
            onconfirm={leaveFor(openNameEditor)}
        />
    {/if}
    <PrefRow title={t.avatar()} hint={t.avatarHint()} kind="action" onclick={leaveFor(openWokaEditor)} />
    <LeaveRow
        title={t.companion()}
        hint={t.companionHint()}
        reason={leave.reasonCompanion()}
        onconfirm={leaveFor(openCompanionEditor)}
    />
</PrefSection>
{#if $profileAvailable || (ENABLE_OPENID && $userIsConnected)}
    <PrefSection title={t.account()}>
        {#if $profileAvailable}
            <PrefRow
                title={t.accountDetails()}
                hint={t.accountDetailsHint()}
                kind="outside"
                onclick={leaveFor(() => openUpstreamMenu(SubMenusInterface.profile))}
            />
        {/if}
        {#if ENABLE_OPENID && $userIsConnected}
            <LeaveRow title={t.logout()} hint={t.logoutHint()} danger endsSession onconfirm={logout} />
        {/if}
    </PrefSection>
{/if}
