<script lang="ts">
    import { focusTrap } from "../../Utils/focusTrap";
    import { surface } from "../../Utils/surfaceTransition";
    import { ADMIN_URL } from "../../Enum/EnvironmentVariable";
    import LL from "../../../i18n/i18n-svelte";
    import Button from "../UI/Button.svelte";

    const uid = $props.id();
    const titleId = `limit-room-title-${uid}`;

    function register() {
        window.open(`${ADMIN_URL}/second-step-register`, "_self");
    }
</script>

<div class="k-scrim pointer-events-auto z-[500]" role="presentation">
    <div class="k-scrim-dim" aria-hidden="true" transition:surface={{ x: 0, y: 0, scale: 1 }}></div>
    <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabindex="-1"
        use:focusTrap
        class="k-chrome k-dialog max-w-md text-center"
        transition:surface
    >
        <section class="k-scroll-y overscroll-contain p-5">
            <h2 id={titleId} class="m-0 text-lg font-bold text-(--k-fg)">{$LL.warning.limitRoom.title()}</h2>
            <p class="mt-2 mb-0 text-sm text-(--k-fg-2)">{$LL.warning.limitRoom.content()}</p>
        </section>

        <section
            class="flex flex-row justify-center gap-3 w-full bg-(--k-card) border-t border-solid border-(--k-border-subtle) p-4"
        >
            <Button
                variant="secondary"
                class="grow"
                onclick={(event) => {
                    event.preventDefault();
                    register();
                }}
            >
                {$LL.warning.limitRoom.createAccount()}
            </Button>
        </section>
    </div>
</div>
