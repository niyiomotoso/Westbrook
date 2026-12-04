/** The legacy build has no Next router: `useSearchParams` just reads the address. */
export function useSearchParams(): URLSearchParams {
  return new URLSearchParams(typeof location !== "undefined" ? location.search : "");
}
