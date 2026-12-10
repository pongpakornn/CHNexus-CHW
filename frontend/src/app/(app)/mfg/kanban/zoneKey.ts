// ZoneCode = DEPT-GROUP (e.g. "PRESS-LINE1"): DEPT = before the first dash, GROUP = after it · no dash = the code is both (STORE, FINAL)
export const deptOf = (zone: string) => (zone.includes("-") ? zone.slice(0, zone.indexOf("-")) : zone);
export const groupOf = (zone: string) => (zone.includes("-") ? zone.slice(zone.indexOf("-") + 1) : zone);
