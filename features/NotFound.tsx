import React from 'react';
import { Link } from 'react-router-dom';
import { PageHeader, buttonClass } from '../components/ui';

/** Any URL that isn't a screen. The Worker answers these with status 404 too (cloudflare/worker.js). */
export const NotFound: React.FC = () => (
  <div>
    <PageHeader title="There's nothing on this page" intro="The link may be old or mistyped. Everything in Fashion Fusion starts from the home page." />
    <div className="flex flex-wrap gap-3">
      <Link to="/" className={buttonClass('primary')}>Go to the home page</Link>
      <Link to="/about" className={buttonClass('secondary')}>How Fashion Fusion works</Link>
    </div>
  </div>
);
