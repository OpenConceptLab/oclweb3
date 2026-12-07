import React from 'react'

export const BANNER_WIDTH = 2400
export const BANNER_HEIGHT = 400

// An organization's banner, as its Overview page shows it: the whole banner at every width, in the shape it's uploaded in
const OrgBanner = ({ image, style }) => (
  <header
    className='col-xs-12 padding-0'
    style={{backgroundImage: `url(${image})`, width: '100%', aspectRatio: `${BANNER_WIDTH} / ${BANNER_HEIGHT}`, backgroundSize: 'cover', backgroundPosition: 'center', ...style}}
  />
)

export default OrgBanner
