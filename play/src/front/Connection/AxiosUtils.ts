import type { AxiosError, AxiosRequestConfig } from "axios";
import axios, { isAxiosError } from "axios";
import axiosRetry, { isNetworkOrIdempotentRequestError, exponentialDelay } from "axios-retry";

import { asError } from "catch-unknown";

import { ABSOLUTE_PUSHER_URL } from "../Enum/ComputedConst";
import { toastStore } from "../Stores/ToastStoreSingleton";
import ConnectionIssueToast from "../Components/Toasts/ConnectionIssueToast.svelte";

export const axiosToPusher = axios.create({
    baseURL: ABSOLUTE_PUSHER_URL,
});

/**
 * This instance of Axios will retry in case of an issue and display an error message as a HTML overlay.
 */
export const axiosWithRetry = axios.create({
    baseURL: ABSOLUTE_PUSHER_URL,
});

/**
 * How many times a failed request is sent again before the failure reaches the caller (eight tries in all). The waits
 * double from 0.2 s to 12.8 s (see `retryDelay`), so a member who cannot reach the server gets the error screen, with
 * its reload button, after about half a minute. With no bound the page stayed on the logo for ever while the console
 * repeated the failed request (`/map` blocked by CORS, a server that is down).
 */
export const MAX_RETRIES = 7;

axiosRetry(axiosWithRetry, {
    retries: MAX_RETRIES,
    // The toast says "retrying automatically": once the retries are spent that is no longer true, and the caller
    // (EntryScene for `/map`) raises the error screen in its place.
    onMaxRetryTimesExceeded: () => {
        hideConnectionIssueMessage();
    },
    shouldResetTimeout: true,
    retryDelay: (retryCount: number) => {
        const time = exponentialDelay(retryCount);
        if (time >= 60_000) {
            return 60_000;
        }
        return time;
    },
    retryCondition: (error: AxiosError) => {
        if (isNetworkOrIdempotentRequestError(error)) {
            return true;
        }

        return error.code !== "ECONNABORTED" && (!error.response || error.response.status == 429);
    },
    onRetry: (retryCount, error: AxiosError, requestConfig: AxiosRequestConfig) => {
        console.info(`Retry attempt #${retryCount} on URL '${requestConfig.url}':`, error.message);
        showConnectionIssueMessage();
    },
});

axiosWithRetry.interceptors.response.use(
    (res) => {
        hideConnectionIssueMessage();
        return res;
    },
    (error: unknown) => {
        // Do not clear error message if the status code is being retried.
        if (
            isAxiosError(error) &&
            (error.status === undefined || (error.status >= 500 && error.status <= 599) || error.status === 429)
        ) {
            return Promise.reject(error);
        }

        hideConnectionIssueMessage();
        return Promise.reject(asError(error));
    },
);

export function showConnectionIssueMessage() {
    toastStore.addToast(ConnectionIssueToast, {}, "connection-issue-toast");
}

export function hideConnectionIssueMessage() {
    toastStore.removeToast("connection-issue-toast");
}
