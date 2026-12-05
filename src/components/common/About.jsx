import React from 'react';
import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Collapse from '@mui/material/Collapse';
import Link from './Link'
import MarkdownContent from './MarkdownContent'

// Three lines, which are 67px with no margin above the first or below the last. A taller text gets a Read more.
const CLOSED_HEIGHT = 68

const About = ({ title, text, style, expanded }) => {
  const { t } = useTranslation()
  const [showAll, setShowAll] = React.useState(Boolean(expanded))
  const [showReadMoreButton, setShowReadMoreButton] = React.useState(false)

  const shouldShowReadMore = () => {
    if(expanded)
      return false
    if(!showAll && text) {
      const el = document.getElementById('about-text')
      if(el && el?.clientHeight)
        return el.clientHeight > CLOSED_HEIGHT
    }
    return Boolean(text)
  }

  React.useEffect(() => {
    setShowReadMoreButton(shouldShowReadMore())
  }, [text])

  return text ? (
    <div className='col-xs-12 padding-0' style={{marginTop: '16px', ...style}}>
      {
        title &&
          <Typography component='h2' sx={{color: '#000', fontWeight: 'bold', marginBottom: '12px'}}>
            {title}
          </Typography>
      }
      <Collapse in={showAll} collapsedSize={CLOSED_HEIGHT}>
        <Box id='about-text' className='col-xs-12 padding-0' sx={{'&& > * > :not(* + *)': {marginTop: 0}, '& > * > :last-child': {marginBottom: 0}}}>
          <MarkdownContent markdown={text} />
        </Box>
      </Collapse>
      {
        showReadMoreButton &&
          <Link onClick={() => setShowAll(!showAll)} sx={{fontSize: '12px', marginTop: '8px'}} color='primary' label={showAll ? t('common.read_less') : t('common.read_more')} />
      }
    </div>
  ) : null
}

export default About;
