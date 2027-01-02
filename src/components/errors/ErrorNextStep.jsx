import React from 'react';
import Typography from '@mui/material/Typography';

// The line and the button under an error's message, each only if given
const ErrorNextStep = ({ description, action }) => (
  <React.Fragment>
    {description && <Typography sx={{fontSize: '14px', color: 'secondary.main', mt: '-8px', mb: '16px'}}>{description}</Typography>}
    {action}
  </React.Fragment>
)

export default ErrorNextStep
