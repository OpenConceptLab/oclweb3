import React from 'react';
import { useTranslation } from 'react-i18next';
import { Divider, Link } from '@mui/material';
import { Copyright as CopyrightIcon } from '@mui/icons-material';
import { get } from 'lodash';
import {
  getAppliedServerConfig
} from '../../common/utils';
import { COMMUNITY_SITE_URL, TERMS_OF_USE_URL, PRIVACY_POLICY_URL } from '../../common/constants';
import AppVersions from './AppVersions';
import './Footer.scss';

const DEFAULT_FOOTER_TEXT = `${new Date().getFullYear()} Open Concept Lab`;

// Bootstrap's a:hover and a:focus color would otherwise win over MUI's
const LEGAL_LINK_SX = { whiteSpace: 'nowrap', '&:hover, &:focus': { color: 'primary.main' } };

const Footer = () => {
  const { t } = useTranslation();
  const text = get(getAppliedServerConfig(), 'info.site.footerText', DEFAULT_FOOTER_TEXT);
  const isDefault = text === DEFAULT_FOOTER_TEXT;

  return (
    <footer className='col-sm-12 footer-container flex-vertical-center' style={{textAlign: 'right'}}>
      {/* On every page, signed in or not: using TBv3 means accepting the Terms of Use */}
      <div className='footer-legal flex-vertical-center'>
        {/* A narrow footer is one row: this link and the versions are in the account menu there */}
        <Link className='footer-wide' href={COMMUNITY_SITE_URL} target='_blank' rel='noopener noreferrer' underline='hover' sx={LEGAL_LINK_SX}>{t('common.community_website')}</Link>
        <Divider orientation='vertical' className='footer-divider-vertical footer-wide' />
        <Link href={TERMS_OF_USE_URL} target='_blank' rel='noopener noreferrer' underline='hover' sx={LEGAL_LINK_SX}>{t('common.terms_of_use')}</Link>
        <Divider orientation='vertical' className='footer-divider-vertical' />
        <Link href={PRIVACY_POLICY_URL} target='_blank' rel='noopener noreferrer' underline='hover' sx={LEGAL_LINK_SX}>{t('common.privacy_policy')}</Link>
      </div>
      <Divider orientation='vertical' className='footer-divider-vertical' />
      <span className='footer-owner flex-vertical-center'>
        {
          isDefault &&
          <CopyrightIcon fontSize='small'/>
        }
        <span className='footer-company'>{text}</span>
      </span>
      <Divider orientation='vertical' className='footer-divider-vertical footer-wide' />
      <div className='footer-wide flex-vertical-center' style={{alignSelf: 'stretch'}}>
        <AppVersions />
      </div>
    </footer>
  );

}

export default Footer;
