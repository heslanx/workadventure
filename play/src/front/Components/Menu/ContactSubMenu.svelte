<script lang="ts">
    import { LL } from "../../../i18n/i18n-svelte";
    import { contactPageStore } from "../../Stores/MenuStore";
</script>

<div>
    <section>
        {#if $contactPageStore}
            <iframe
                title={$LL.menu.sub.contact()}
                src={$contactPageStore}
                allow="clipboard-read; clipboard-write self {$contactPageStore}"
                allowfullscreen
                class="border-0 w-full h-dvh"
                allowtransparency
                style="color-scheme: auto"
            ></iframe>
        {:else}
            <div class="flex flex-col gap-4 p-4 text-(--k-fg)">
                <section
                    class="rounded-(--k-radius-menu) border border-solid border-(--k-border) bg-(--k-elevated) p-4"
                >
                    <h3 class="m-0 text-base font-semibold text-(--k-fg)">
                        {$LL.menu.contact.gettingStarted.title()}
                    </h3>
                    <p class="mt-2 mb-0 text-sm text-(--k-fg-2)">
                        {$LL.menu.contact.gettingStarted.description()}
                    </p>
                </section>

                <section
                    class="rounded-(--k-radius-menu) border border-solid border-(--k-border) bg-(--k-elevated) p-4"
                >
                    <h3 class="m-0 text-base font-semibold text-(--k-fg)">
                        {$LL.menu.contact.createMap.title()}
                    </h3>
                    <p class="mt-2 mb-0 text-sm text-(--k-fg-2)">
                        {$LL.menu.contact.createMap.description()}
                    </p>
                </section>
            </div>
        {/if}
    </section>
</div>
