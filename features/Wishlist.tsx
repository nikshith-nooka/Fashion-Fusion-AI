import React from 'react';
import { useNavigate } from 'react-router-dom';
import { MyntraLink, ProductCard, ProductGridSkeleton } from '../components/ProductCard';
import { useToast } from '../components/Toast';
import { Button, EmptyState, PageHeader, PriceNote, ShopNote } from '../components/ui';
import { HeartIcon, TrashIcon } from '../components/Icons';
import { useProfile } from '../contexts/ProfileContext';
import { useLive } from '../contexts/useLive';
import { listWishlist, removeFromWishlist } from '../services/dbService';
import { CATALOG } from '../services/outfits';

const BY_ID = new Map(CATALOG.map(i => [i.id, i]));

/** Catalogue pieces you added from their product page, newest first. */
export const Wishlist: React.FC = () => {
  const { uid } = useProfile();
  const toast = useToast();
  const navigate = useNavigate();
  const list = useLive(() => listWishlist(uid), [uid]);
  const items = (list ?? []).map(e => BY_ID.get(e.itemId)).filter(i => !!i);

  return (
    <div>
      <PageHeader title="Wishlist" intro="Pieces you want to remember. Open one to style it, or search Myntra for something similar." />
      {!list ? <ProductGridSkeleton n={4} /> : items.length ? (
        <>
          <ul className="grid gap-x-4 gap-y-10 grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
            {items.map(i => (
              <li key={i.id}>
                <ProductCard item={i} footer={
                  <div className="flex flex-col items-start gap-1">
                    <MyntraLink item={i} className="text-sm" />
                    <Button variant="ghost" size="sm" className="-ml-2 px-2" aria-label={`Remove ${i.name} from your wishlist`}
                      onClick={async () => { await removeFromWishlist(uid, i.id); toast('Removed from your wishlist'); }}>
                      <TrashIcon className="w-4 h-4" /> Remove
                    </Button>
                  </div>
                } />
              </li>
            ))}
          </ul>
          <PriceNote what="Prices, sizes and stock" className="mt-10" />
          <ShopNote className="mt-3" />
        </>
      ) : (
        <EmptyState icon={<HeartIcon className="w-6 h-6" />} title="Your wishlist is empty" action={<Button onClick={() => navigate('/shop')}>Browse the shop</Button>}>
          Tap "Add to wishlist" on any piece in the shop or in a look, and it will wait for you here.
        </EmptyState>
      )}
    </div>
  );
};
