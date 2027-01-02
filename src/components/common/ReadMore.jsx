import React from 'react';
import { useTranslation } from 'react-i18next';
import Collapse from '@mui/material/Collapse';
import Link from './Link'

// Content taller than closedHeight (px) shows that much of it, and a Read more. A function as children gets whether it's open.
const ReadMore = ({ closedHeight, expanded, children }) => {
  const { t } = useTranslation()
  const ref = React.useRef(null)
  const [isOpen, setIsOpen] = React.useState(Boolean(expanded))
  const [height, setHeight] = React.useState(closedHeight) // of the content while it's closed

  React.useEffect(() => {
    if(isOpen)
      return undefined
    const el = ref.current
    const observer = new window.ResizeObserver(() => setHeight(el.offsetHeight))
    observer.observe(el)
    return () => observer.disconnect()
  }, [isOpen])

  return (
    <>
      <Collapse in={isOpen} collapsedSize={Math.min(height, closedHeight)}>
        <div ref={ref} style={{display: 'flow-root'}}>
          {typeof children === 'function' ? children(isOpen) : children}
        </div>
      </Collapse>
      {
        !expanded && height > closedHeight &&
          <Link onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} sx={{fontSize: '12px', marginTop: '8px'}} color='primary' label={isOpen ? t('common.read_less') : t('common.read_more')} />
      }
    </>
  )
}

export default ReadMore
