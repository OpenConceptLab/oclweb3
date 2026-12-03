import React from 'react';
import TextField from '@mui/material/TextField'
import Autocomplete from '@mui/material/Autocomplete'
import Skeleton from '@mui/material/Skeleton'
import GroupHeader from './GroupHeader';
import GroupItems from './GroupItems';
import { generateRandomString } from '../../common/utils'
import { getSelectedOption } from './selectedOption'

const AutocompleteGroupByRepoSummary = ({id, options, label, value, onChange, edit, required, freeSolo, helperText, error}) => {
  const selectedRef = React.useRef('')
  const selected = getSelectedOption(options, value, freeSolo, selectedRef.current)
  selectedRef.current = selected
  const isLoaded = options?.length && (!edit || !required || value)
  return isLoaded ?
    <Autocomplete
      openOnFocus
      freeSolo={freeSolo}
      id={id}
      options={options}
      getOptionLabel={option => option.name || ''}
      isOptionEqualToValue={(option, selectedOption) => option.id === selectedOption.id}
      fullWidth
      required
      groupBy={option => option.resultType}
      renderGroup={(params) => {
        const key = params.key || params.group || generateRandomString()
        return (
          <li key={key} style={{listStyle: 'none'}}>
          <GroupHeader>{params.group}</GroupHeader>
          <GroupItems>{params.children}</GroupItems>
        </li>
        )
      }}
      size='small'
      renderInput={
        params => <TextField
                    {...params}
                    required={required}
                    label={label}
                    variant="outlined"
                    size='small'
                    fullWidth
                    helperText={helperText}
                    error={error}
                  />
      }
      onChange={(event, value) => onChange(id, value?.id || '')}
      value={selected}
    />
  : <Skeleton variant="rounded" width='100%' height={40} />
}

export default AutocompleteGroupByRepoSummary
