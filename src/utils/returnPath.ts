// Where to send a student after they sign in. Only the logged-in area and the
// screens that ask for a sign-in are accepted, so a crafted link cannot bounce
// the app anywhere else.
export function safeReturnPath(raw: unknown): string | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string") return null;
  if (!/^\/(user|cart|bundles|tutor|live-courses|pay|expert|organisation)(\/|\?|$)/.test(value)) return null;
  if (value.includes("//") || value.includes("\\") || value.includes("://")) {
    return null;
  }
  return value;
}

type NavRoute = { name?: string; path?: string; state?: NavState };
type NavState = { routes?: NavRoute[]; index?: number };

// The /user screen a navigation is heading to while the user layout holds it
// back: the deepest route under "user" in the root state carries its path.
export function pendingUserPath(rootState: unknown): string | null {
  const findUser = (state: NavState | undefined): NavRoute | null => {
    for (const route of state?.routes ?? []) {
      if (route.name === "user") return route;
      const found = findUser(route.state);
      if (found) return found;
    }
    return null;
  };

  let route = findUser(rootState as NavState);
  while (route?.state?.routes?.length) {
    const { routes, index } = route.state;
    route = routes[index ?? routes.length - 1];
  }
  return safeReturnPath(route?.path);
}
