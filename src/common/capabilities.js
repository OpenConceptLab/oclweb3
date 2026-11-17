export const hasCapabilityAccess = (user, capability) => {
  const entry = (user?.capabilities || []).find(c => c?.name === capability)
  return Number.isInteger(entry?.limit) && entry.limit >= 0
}
