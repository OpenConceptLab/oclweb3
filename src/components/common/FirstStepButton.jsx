import React from 'react';
import Button from '@mui/material/Button'
import GAService from '../../services/GAService'

// A step offered where there's nothing yet. `step` and `place` name it in analytics.
const FirstStepButton = ({ step, place, secondary, onClick, ...rest }) => (
  <Button
    variant={secondary ? 'text' : 'contained'}
    sx={{textTransform: 'none'}}
    {...rest}
    onClick={event => {
      GAService.recordFirstStep(step, place)
      onClick?.(event)
    }}
  />
)

export default FirstStepButton
