import React from 'react';
import { useTranslation } from 'react-i18next'
import ErrorNextStep from './ErrorNextStep';

const NetworkError = ({ nested, message, description, action }) => {
  const { t } = useTranslation()
  return (
    <div style={{display: 'flex', height: nested ? '100%' : 'calc(var(--app-height) - 100px)', padding: nested ? '24px 16px' : 0, boxSizing: 'border-box', alignItems: 'center', justifyContent: 'center', textAlign: 'center', flexDirection: 'column'}}>
      <div className='col-xs-12'>
        <p style={{color: '#000', fontSize: nested ? '20px' : '24px', margin: '16px 0'}}>
          {message || t('errors.network_error')}
        </p>
      </div>
      <ErrorNextStep description={description} action={action} />
    </div>
  )
}

export default NetworkError;
