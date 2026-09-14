export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startPlayerStatusPoller } = await import("./lib/poller");
    startPlayerStatusPoller();
  }
}
