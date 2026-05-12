export function createLatestRouteRunner() {
  let latestRequestId = 0;

  return {
    async run({ loadRoutes, commitRoutes }) {
      const requestId = latestRequestId + 1;
      latestRequestId = requestId;
      const routes = await loadRoutes();

      if (requestId !== latestRequestId) {
        return { stale: true, routes };
      }

      commitRoutes(routes);
      return { stale: false, routes };
    },
    getLatestRequestId() {
      return latestRequestId;
    },
  };
}
