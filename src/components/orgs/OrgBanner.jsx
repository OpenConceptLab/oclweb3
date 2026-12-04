import React from 'react'

// An organization's banner, as its Overview page shows it: it fills the width, so narrow screens crop its sides evenly
const OrgBanner = ({ image, style }) => (
  <header
    className='col-xs-12 padding-0'
    style={{backgroundImage: `url(${image})`, width: '100%', height: '200px', backgroundSize: 'cover', backgroundPosition: 'center', ...style}}
  />
)

export default OrgBanner
