import React from 'react';
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import MarkdownContent from './MarkdownContent'
import ReadMore from './ReadMore'

// Three lines, which are 67px with no margin above the first or below the last
const CLOSED_HEIGHT = 68

const About = ({ title, text, style, expanded }) => {
  return text ? (
    <div className='col-xs-12 padding-0' style={{marginTop: '16px', ...style}}>
      {
        title &&
          <Typography component='h2' sx={{color: '#000', fontWeight: 'bold', marginBottom: '12px'}}>
            {title}
          </Typography>
      }
      <ReadMore closedHeight={CLOSED_HEIGHT} expanded={expanded}>
        <Box id='about-text' className='col-xs-12 padding-0' style={{minHeight: expanded ? undefined : CLOSED_HEIGHT}} sx={{'&& > * > :not(* + *)': {marginTop: 0}, '& > * > :last-child': {marginBottom: 0}}}>
          <MarkdownContent markdown={text} />
        </Box>
      </ReadMore>
    </div>
  ) : null
}

export default About;
