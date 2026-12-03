// The same object while its id and name are: a new one makes MUI's Autocomplete reset the text being typed
export const getSelectedOption = (options, value, freeSolo, previous) => {
  const option = (options || []).find(({id}) => id === value)
  if(!option && !freeSolo)
    return ''
  const name = option?.name || value
  return previous && previous.id === value && previous.name === name ? previous : {id: value, name}
}
