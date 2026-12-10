// The repositories Add References offers for what was typed, in the order the search ranked them: each whose name, id,
// short code, owner or canonical URL contains it, ignoring case, so the host of a canonical URL finds its repository
export const filterSeedOptions = (options, { inputValue }) => {
  if (!inputValue) return options
  const q = inputValue.toLowerCase()
  return options.filter(o =>
    [o.name, o.id, o.short_code, o.owner, o.canonical_url].some(value => (value || '').toLowerCase().includes(q))
  )
}
