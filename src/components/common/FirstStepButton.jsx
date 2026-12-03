import React from 'react';
import Button from '@mui/material/Button'
import GAService from '../../services/GAService'

// A step offered where there's nothing yet. `step` and `place` name it in analytics.
const FirstStepButton = ({ step, place, secondary, ...rest }) => (
  <Button
    variant={secondary ? 'text' : 'contained'}
    onClick={() => GAService.recordFirstStep(step, place)}
    sx={{textTransform: 'none'}}
    {...rest}
  />
)

export default FirstStepButton
