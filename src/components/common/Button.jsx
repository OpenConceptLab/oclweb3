import React from 'react';

import Chip from '@mui/material/Chip';
import merge from 'lodash/merge';


// A Tooltip around it needs the ref
const Button = React.forwardRef(({style, sx, ...rest}, ref) => (
  <Chip ref={ref} sx={merge({height: '40px', borderRadius: '100px', padding: '0 8px'}, (style || sx || {}))} {...rest} />
))
Button.displayName = 'Button'

export default Button;
