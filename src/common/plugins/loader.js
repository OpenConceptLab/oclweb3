async function loadPrivateExport(name) {
  try {
    // webpack won't try to resolve this at build time
    /*eslint no-undef: 0*/
    const mod = await import("ocl-analytics-web");
    return mod[name] || null;
  } catch (e) {
    return null;
  }
}

export function loadUsageDashboard() {
  return loadPrivateExport("UsageDashboard");
}

// A component the private package renders under the name on a user's profile, or null without the package
export function loadUserProfileExtension() {
  return loadPrivateExport("UserProfileExtension");
}

// The same on an organization's page, above its summary
export function loadOrgProfileExtension() {
  return loadPrivateExport("OrgProfileExtension");
}

// and under the title of its Edit Members
export function loadOrgMembersExtension() {
  return loadPrivateExport("OrgMembersExtension");
}

export function loadProfileTabs() {
  return loadPrivateExport("ProfileTabs");
}

// The sections of an organization's settings for `currentUser`, {key, label, icon, Component}, which the package works out
export function loadOrgSettings(context) {
  return loadPrivateExport("getOrgSettings").then(getOrgSettings => getOrgSettings ? getOrgSettings(context) : []).catch(() => []);
}
