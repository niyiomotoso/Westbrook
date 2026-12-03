/**
 * How long a page load waits for the network before the saved copy is used.
 * Long enough that a slow update reload gets the NEW page (the old saved page
 * points at files that the update clean-up has already deleted), short enough
 * that a connected-but-no-internet screen still shows the saved page.
 */
export const PAGE_NETWORK_TIMEOUT_SECONDS = 10;
