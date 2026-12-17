import React from 'react'
import { useTranslation } from 'react-i18next'

import APIService from '../../services/APIService'
import { dropVersion } from '../../common/utils'
import NewExpansion from './NewExpansion'
import { EXPANSIONS_QUERY } from './expansionReads'
import { getHeadCopyOptions, getNewVersionStart, isHeadDefault } from './newExpansionPresets'

const NewVersionExpansion = ({ open, head, versionID, onClose, onCreate }) => {
  const { t } = useTranslation()
  const [headExpansions, setHeadExpansions] = React.useState(null)
  const headURL = head?.url ? `${dropVersion(head.url)}HEAD/` : null

  React.useEffect(() => {
    if(!headURL) return undefined
    let current = true
    APIService.new().overrideURL(headURL).appendToUrl('expansions/').get(null, null, EXPANSIONS_QUERY).then(response => {
      if(current) setHeadExpansions(Array.isArray(response?.data) ? response.data : [])
    })
    return () => { current = false }
  }, [headURL])

  const copyFrom = getHeadCopyOptions(headExpansions, head?.expansion_url)
  const headDefault = copyFrom.find(option => isHeadDefault(option.expansion))?.expansion || null

  return (
    <NewExpansion
      open={Boolean(open) && headExpansions !== null}
      onClose={onClose}
      version={null}
      versionLabel={versionID}
      line={t('repo.new_expansion_screen.line_new_version', { version: versionID, interpolation: { escapeValue: false } })}
      copyFrom={copyFrom}
      headDefault={headDefault}
      start={getNewVersionStart(headDefault)}
      submitLabel={t('repo.create_version')}
      onCreate={payload => Promise.resolve(onCreate(payload)).then(Boolean)}
    />
  )
}

export default NewVersionExpansion
