import React, { useState, useEffect } from 'react';
import { getAllUsers, getCorrections, type Correction } from '../services/dbService';
import { pieceFromWardrobe } from '../services/styleEngine';
import { answeredCount } from '../services/personalise';
import { useProfile } from '../contexts/ProfileContext';
import { useToast } from '../components/Toast';
import { Button, Card, ErrorNote, PageHeader, Skeleton } from '../components/ui';
import { DownloadIcon } from '../components/Icons';
import type { UserProfile } from '../types';

const COLLECTION = { menswear: 'Menswear', womenswear: 'Womenswear', both: 'Both', '': 'Not set' };

export const AdminStats: React.FC = () => {
    const { username: adminUsername } = useProfile();
    const toast = useToast();
    const [users, setUsers] = useState<UserProfile[]>([]);
    const [corrections, setCorrections] = useState<Correction[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        (async () => {
            try {
                const [allUsers, fixes] = await Promise.all([getAllUsers(), getCorrections()]);
                setCorrections(fixes);
                setUsers(allUsers.filter(user => user.username.toLowerCase() !== adminUsername.toLowerCase()));
            } catch (e) {
                console.error(e);
                setError("Couldn't read the accounts saved in this browser.");
            } finally {
                setIsLoading(false);
            }
        })();
    }, [adminUsername]);

    // Wardrobe fixes in the format ml/train_garments.py --feedback reads.
    const exportCorrections = () => {
        const rows = corrections.map(c => ({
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

    return (
        <div>
            <PageHeader title="Admin" intro="Everyone who uses Fashion Fusion in this browser." />
            {error ? <ErrorNote>{error}</ErrorNote> : (
                <div className="space-y-6">
                    <Card className="overflow-hidden">
                        <div className="flex items-baseline justify-between px-5 py-4 border-b border-line">
                            <h2 className="font-semibold">Accounts</h2>
                            <p className="text-sm text-ink-3 num">{isLoading ? '' : `${users.length} other ${users.length === 1 ? 'person' : 'people'}`}</p>
                        </div>
                        {/* Small screens: one card per account instead of a wide table. */}
                        <ul className="lg:hidden divide-y divide-line">
                            {isLoading ? [0, 1, 2].map(i => (
                                <li key={i} className="px-5 py-4 space-y-2"><Skeleton className="h-4 w-32" /><Skeleton className="h-3 w-48" /></li>
                            )) : users.length ? users.map(user => {
                                const { done, total } = answeredCount(user.preferences);
                                return (
                                    <li key={user.uid} className="px-5 py-4">
                                        <p className="font-semibold">{user.username}</p>
                                        <p className="text-sm text-ink-2 break-all">{user.email ?? (user.uid === 'guest' ? 'Guest' : 'None')}</p>
                                        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                                            {([['Collection', COLLECTION[user.preferences.category]], ['Style DNA', user.styleDNA?.title ?? 'Not taken'],
                                                ['Answers', `${done} of ${total}`], ['Wardrobe', String(user.wardrobe.length)]] as const).map(([k, v]) => (
                                                <div key={k}><dt className="text-ink-3">{k}</dt><dd className="text-ink-2 num">{v}</dd></div>
                                            ))}
                                        </dl>
                                    </li>
                                );
                            }) : (
                                <li className="px-5 py-10 text-center text-ink-3">Nobody else has an account in this browser yet.</li>
                            )}
                        </ul>
                        <div className="hidden lg:block overflow-x-auto">
                            <table className="w-full min-w-[720px] text-left text-sm">
                                <thead className="text-ink-3">
                                    <tr className="border-b border-line">
                                        {['Name', 'Email', 'Collection', 'Style DNA', 'Answers', 'Wardrobe'].map(h => <th key={h} scope="col" className="px-5 py-3 font-medium">{h}</th>)}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-line">
                                    {isLoading ? [0, 1, 2].map(i => (
                                        <tr key={i}>{[0, 1, 2, 3, 4, 5].map(j => <td key={j} className="px-5 py-4"><Skeleton className="h-4 w-20" /></td>)}</tr>
                                    )) : users.length ? users.map(user => {
                                        const { done, total } = answeredCount(user.preferences);
                                        return (
                                            <tr key={user.uid}>
                                                <td className="px-5 py-3.5 font-semibold">{user.username}</td>
                                                <td className="px-5 py-3.5 text-ink-2">{user.email ?? (user.uid === 'guest' ? 'Guest' : 'None')}</td>
                                                <td className="px-5 py-3.5 text-ink-2">{COLLECTION[user.preferences.category]}</td>
                                                <td className="px-5 py-3.5 text-ink-2">{user.styleDNA?.title ?? 'Not taken'}</td>
                                                <td className="px-5 py-3.5 text-ink-2 num">{done} of {total}</td>
                                                <td className="px-5 py-3.5 text-ink-2 num">{user.wardrobe.length}</td>
                                            </tr>
                                        );
                                    }) : (
                                        <tr><td colSpan={6} className="px-5 py-10 text-center text-ink-3">Nobody else has an account in this browser yet.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </Card>
                    <Card className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                            <h2 className="font-semibold">Wardrobe corrections</h2>
                            <p className="text-sm text-ink-2 mt-1">
                                <span className="num">{corrections.length}</span> item{corrections.length === 1 ? '' : 's'} renamed or re-sorted by people here. Export them to improve how wardrobe photos are read.
                            </p>
                        </div>
                        <Button variant="secondary" onClick={exportCorrections} disabled={!corrections.length || isLoading}><DownloadIcon className="w-4 h-4" />Export corrections</Button>
                    </Card>
                </div>
            )}
        </div>
    );
};
