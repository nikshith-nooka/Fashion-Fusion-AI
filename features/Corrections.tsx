import React, { useState, useEffect } from 'react';
import { getCorrections, type Correction } from '../services/dbService';
import { pieceFromWardrobe } from '../services/styleEngine';
import { useProfile } from '../contexts/ProfileContext';
import { useToast } from '../components/Toast';
import { Button, Card, ErrorNote, PageHeader } from '../components/ui';
import { DownloadIcon } from '../components/Icons';

/** Your own wardrobe photo corrections, exported for retraining (ml/train_garments.py --feedback). */
export const Corrections: React.FC = () => {
    const { uid } = useProfile();
    const toast = useToast();
    const [corrections, setCorrections] = useState<Correction[] | null>(null);
    const [error, setError] = useState(false);

    useEffect(() => {
        getCorrections(uid).then(setCorrections, e => { console.error(e); setError(true); });
    }, [uid]);

    const exportCorrections = () => {
        const rows = (corrections ?? []).map(c => ({
            features: c.features,
            category: c.corrected.category,
            type: pieceFromWardrobe({ id: c.itemId, imageUrl: '', ...c.corrected }).type,
            name: c.corrected.name,
            color: c.corrected.color,
            predicted: c.predicted,
            at: c.at,
        }));
        const url = URL.createObjectURL(new Blob([JSON.stringify(rows)], { type: 'application/json' }));
        const a = Object.assign(document.createElement('a'), { href: url, download: 'fashion-fusion-corrections.json' });
        a.click();
        URL.revokeObjectURL(url);
        toast(`Exported ${rows.length} correction${rows.length === 1 ? '' : 's'}`);
    };

    const n = corrections?.length ?? 0;
    return (
        <div>
            <PageHeader title="Photo corrections" intro="When you fix what we read from a wardrobe photo, the fix is kept here. Export your fixes to retrain the classifier." />
            {error ? <ErrorNote>Couldn't read your corrections from this browser.</ErrorNote> : (
                <Card className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <h2 className="font-semibold">Your corrections</h2>
                        <p className="text-sm text-ink-2 mt-1">
                            <span className="num">{corrections ? n : '…'}</span> piece{n === 1 ? '' : 's'} you renamed or re-sorted. The file holds each photo's 768 image features and your fix, never the photo itself.
                        </p>
                    </div>
                    <Button variant="secondary" onClick={exportCorrections} disabled={!n}><DownloadIcon className="w-4 h-4" />Export corrections</Button>
                </Card>
            )}
        </div>
    );
};
