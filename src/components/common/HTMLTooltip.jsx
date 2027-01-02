import React from 'react';
import { styled } from '@mui/material/styles';
import Tooltip, { tooltipClasses } from '@mui/material/Tooltip';
import { WHITE, SECONDARY_COLORS, SURFACE_COLORS } from '../../common/colors'

// The look of the app's rich tooltip, also used by the home page's coach mark
export const HTML_TOOLTIP_STYLE = {
  backgroundColor: WHITE,
  color: SECONDARY_COLORS.main,
  border: '1px solid',
  borderColor: SURFACE_COLORS.nv80,
  borderRadius: '5px',
  padding: '12px',
  boxShadow: '0 2px 3px 0 rgba(0, 0, 0, 0.3), 0 6px 10px 4px rgba(0, 0, 0, 0.15);'
}

const HTMLTooltip = styled(({ className, ...props }) => (
  <Tooltip arrow={false} {...props} classes={{ popper: className }} />
))(({ theme }) => ({
  [`& .${tooltipClasses.tooltip}`]: {
    ...HTML_TOOLTIP_STYLE,
    minWidth: 285,
    width: 'auto',
    maxWidth: 285,
    fontSize: theme.typography.pxToRem(12),
  },
}));


export default HTMLTooltip;
