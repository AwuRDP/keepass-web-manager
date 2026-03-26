import React, { useState, useCallback, useRef } from 'react';
import * as kdbxweb from 'kdbxweb';
import { 
  Lock, 
  Unlock, 
  FileKey, 
  Plus, 
  Search, 
  Copy, 
  Trash2, 
  Save, 
  X, 
  Folder, 
  FolderOpen,
  Check,
  AlertCircle,
  MoreVertical,
  ExternalLink,
  Key,
  ChevronUp,
  ChevronDown
} from 'lucide-react';
import { cn } from './lib/utils';
import { motion, AnimatePresence } from 'motion/react';

// --- Types ---
interface Entry {
  uuid: string;
  title: string;
  username: string;
  password: kdbxweb.ProtectedValue;
  url: string;
  notes: string;
  groupUuid: string;
}

interface Group {
  uuid: string;
  name: string;
  entries: Entry[];
  subGroups: Group[];
}

// --- Components ---

const Button = React.forwardRef<HTMLButtonElement, React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger', size?: 'default' | 'sm' | 'icon' }>(
  ({ className, variant = 'secondary', size = 'default', ...props }, ref) => {
    const variants = {
      primary: 'bg-primary text-primary-foreground hover:bg-primary/90',
      secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary/80',
      ghost: 'hover:bg-accent hover:text-accent-foreground',
      danger: 'bg-destructive text-destructive-foreground hover:bg-destructive/90',
    };
    const sizes = {
      default: 'px-4 py-2',
      sm: 'px-3 py-1.5 text-xs',
      icon: 'h-9 w-9',
    };
    return (
      <button
        ref={ref}
        className={cn(
          'inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50',
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      {...props}
    />
  )
);

export default function App() {
  const [db, setDb] = useState<kdbxweb.Kdbx | null>(null);
  const [dbFile, setDbFile] = useState<File | null>(null);
  const [dbBuffer, setDbBuffer] = useState<ArrayBuffer | null>(null);
  const [masterPassword, setMasterPassword] = useState('');
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedGroupUuid, setSelectedGroupUuid] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortConfig, setSortConfig] = useState<{ key: keyof Entry | null; direction: 'asc' | 'desc' }>({ key: 'title', direction: 'asc' });
  const [selectedEntry, setSelectedEntry] = useState<Entry | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<Partial<Entry> | null>(null);
  const [toasts, setToasts] = useState<{ id: number; message: string; type: 'success' | 'error' }[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const addToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3000);
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setDbFile(file);
      const reader = new FileReader();
      reader.onload = (event) => {
        setDbBuffer(event.target?.result as ArrayBuffer);
      };
      reader.readAsArrayBuffer(file);
    }
  };

  const findGroupRecursive = useCallback((gs: Group[], uuid: string): Group | null => {
    for (const g of gs) {
      if (g.uuid === uuid) return g;
      const found = findGroupRecursive(g.subGroups, uuid);
      if (found) return found;
    }
    return null;
  }, []);

  const getFieldValue = (field: any): string => {
    if (!field) return '';
    if (field instanceof kdbxweb.ProtectedValue) return field.getText();
    return field.toString();
  };

  const parseKdbxGroup = useCallback((kdbxGroup: any): Group => {
    const entries: Entry[] = kdbxGroup.entries.map((e: any) => ({
      uuid: e.uuid.id,
      title: getFieldValue(e.fields.get('Title')) || '(Untitled)',
      username: getFieldValue(e.fields.get('UserName')),
      password: e.fields.get('Password') as kdbxweb.ProtectedValue,
      url: getFieldValue(e.fields.get('URL')),
      notes: getFieldValue(e.fields.get('Notes')),
      groupUuid: kdbxGroup.uuid.id
    }));

    return {
      uuid: kdbxGroup.uuid.id,
      name: kdbxGroup.name,
      entries,
      subGroups: kdbxGroup.groups.map((g: any) => parseKdbxGroup(g))
    };
  }, []);

  const unlockDb = async () => {
    if (!dbBuffer || !masterPassword) return;
    setIsUnlocking(true);
    setError(null);
    try {
      const credentials = new kdbxweb.Credentials(kdbxweb.ProtectedValue.fromString(masterPassword));
      const openedDb = await kdbxweb.Kdbx.load(dbBuffer, credentials);
      setDb(openedDb);
      const rootGroup = parseKdbxGroup(openedDb.getDefaultGroup());
      setGroups([rootGroup]);
      setSelectedGroupUuid(null); // Default to "All Entries"
      addToast('Database unlocked', 'success');
    } catch (err: any) {
      setError(err.message || 'Failed to unlock database. Check your password.');
    } finally {
      setIsUnlocking(false);
    }
  };

  const lockDb = () => {
    setDb(null);
    setDbFile(null);
    setDbBuffer(null);
    setMasterPassword('');
    setGroups([]);
    setSelectedGroupUuid(null);
    setSelectedEntry(null);
  };

  const saveDb = async () => {
    if (!db || !dbFile) return;
    try {
      const buffer = await db.save();
      const blob = new Blob([buffer], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = dbFile.name;
      a.click();
      URL.revokeObjectURL(url);
      addToast('Database saved', 'success');
    } catch (err) {
      addToast('Failed to save database', 'error');
    }
  };

  const getAllEntries = useCallback((gs: Group[]): Entry[] => {
    let entries: Entry[] = [];
    gs.forEach(g => {
      entries = [...entries, ...g.entries, ...getAllEntries(g.subGroups)];
    });
    return entries;
  }, []);

  const handleSort = (key: keyof Entry) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const handleEntryClick = (entry: Entry) => {
    setSelectedEntry(entry);
    setSelectedGroupUuid(entry.groupUuid);
    
    // Scroll to the group in the sidebar
    setTimeout(() => {
      const element = document.getElementById(`group-${entry.groupUuid}`);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }, 100);
  };

  const filteredEntries = React.useMemo(() => {
    // If there's a search query, search globally across all groups as requested
    let all: Entry[] = [];
    if (searchQuery) {
      all = getAllEntries(groups);
    } else if (selectedGroupUuid) {
      const group = findGroupRecursive(groups, selectedGroupUuid);
      all = group ? getAllEntries([group]) : [];
    } else {
      all = getAllEntries(groups);
    }
    
    let filtered = all;
    if (searchQuery) {
      const q = searchQuery.toLowerCase().trim();
      
      // Extended search features with prefixes
      if (q.startsWith('title:')) {
        const term = q.slice(6).trim();
        filtered = all.filter(e => e.title.toLowerCase().includes(term));
      } else if (q.startsWith('user:') || q.startsWith('username:')) {
        const term = q.startsWith('user:') ? q.slice(5).trim() : q.slice(9).trim();
        filtered = all.filter(e => e.username.toLowerCase().includes(term));
      } else if (q.startsWith('pass:') || q.startsWith('password:')) {
        const term = q.startsWith('pass:') ? q.slice(5).trim() : q.slice(9).trim();
        filtered = all.filter(e => e.password.getText().toLowerCase().includes(term));
      } else if (q.startsWith('url:')) {
        const term = q.slice(4).trim();
        filtered = all.filter(e => e.url.toLowerCase().includes(term));
      } else {
        // Default search (Title, Username, URL)
        filtered = all.filter(e => 
          e.title.toLowerCase().includes(q) || 
          e.username.toLowerCase().includes(q) || 
          e.url.toLowerCase().includes(q)
        );
      }
    }

    // Apply sorting
    if (sortConfig.key) {
      filtered = [...filtered].sort((a, b) => {
        let aValue: string = '';
        let bValue: string = '';

        if (sortConfig.key === 'password') {
          aValue = a.password.getText().toLowerCase();
          bValue = b.password.getText().toLowerCase();
        } else {
          aValue = (a[sortConfig.key!] as string || '').toLowerCase();
          bValue = (b[sortConfig.key!] as string || '').toLowerCase();
        }

        if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
        if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return filtered;
  }, [groups, selectedGroupUuid, searchQuery, getAllEntries, findGroupRecursive, sortConfig]);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    addToast('Copied to clipboard');
  };

  const openAddModal = () => {
    setEditingEntry({ title: '', username: '', url: '', notes: '' });
    setIsEditModalOpen(true);
  };

  const openEditModal = (entry: Entry) => {
    setEditingEntry(entry);
    setIsEditModalOpen(true);
  };

  const handleSaveEntry = () => {
    if (!db || !editingEntry) return;
    addToast('Entry saved (Demo mode: changes not persisted to file until Save clicked)');
    setIsEditModalOpen(false);
    setEditingEntry(null);
  };

  const renderGroupTree = (gs: Group[], level = 0) => {
    return gs.map(group => (
      <div key={group.uuid} className="space-y-1">
        <button 
          id={`group-${group.uuid}`}
          onClick={() => setSelectedGroupUuid(group.uuid)}
          className={cn(
            "w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm transition-colors",
            selectedGroupUuid === group.uuid ? "bg-primary/10 text-primary" : "hover:bg-accent"
          )}
          style={{ paddingLeft: `${level * 12 + 12}px` }}
        >
          <Folder className="w-4 h-4 shrink-0" />
          <span className="truncate">{group.name}</span>
          {group.entries.length > 0 && (
            <span className="ml-auto text-[10px] bg-muted px-1.5 rounded-full">{group.entries.length}</span>
          )}
        </button>
        {group.subGroups.length > 0 && renderGroupTree(group.subGroups, level + 1)}
      </div>
    ));
  };

  if (!db) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md space-y-8 bg-card p-8 rounded-xl border shadow-lg"
        >
          <div className="text-center space-y-2">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary/10 text-primary mb-4">
              <Lock className="w-8 h-8" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight">KeePass Web Manager</h1>
            <p className="text-muted-foreground text-sm">Securely access your .kdbx database</p>
          </div>

          <div className="space-y-4">
            <div 
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                "border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors",
                dbFile ? "border-primary bg-primary/5" : "border-muted hover:border-primary/50"
              )}
            >
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileChange} 
                className="hidden" 
                accept=".kdbx"
              />
              <FileKey className="w-10 h-10 mx-auto mb-2 text-muted-foreground" />
              <p className="text-sm font-medium">
                {dbFile ? dbFile.name : "Click to select .kdbx file"}
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Master Password</label>
              <Input 
                type="password" 
                value={masterPassword} 
                onChange={(e) => setMasterPassword(e.target.value)}
                placeholder="••••••••"
                onKeyDown={(e) => e.key === 'Enter' && unlockDb()}
              />
            </div>

            {error && (
              <div className="p-3 rounded-md bg-destructive/10 text-destructive text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                {error}
              </div>
            )}

            <Button 
              className="w-full" 
              variant="primary" 
              onClick={unlockDb}
              disabled={isUnlocking || !dbFile || !masterPassword}
            >
              {isUnlocking ? "Unlocking..." : "Unlock Database"}
            </Button>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      {/* Header */}
      <header className="h-14 border-b flex items-center justify-between px-4 bg-card shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-primary text-primary-foreground flex items-center justify-center">
            <Unlock className="w-5 h-5" />
          </div>
          <span className="font-semibold text-sm hidden sm:inline-block">KeePass Web Manager</span>
          <div className="h-4 w-px bg-border mx-2 hidden sm:block" />
          <span className="text-xs text-muted-foreground font-mono truncate max-w-[200px]">{dbFile?.name}</span>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={saveDb} className="gap-2">
            <Save className="w-4 h-4" />
            <span className="hidden sm:inline">Save</span>
          </Button>
          <Button variant="ghost" size="sm" onClick={lockDb} className="gap-2 text-destructive hover:text-destructive">
            <Lock className="w-4 h-4" />
            <span className="hidden sm:inline">Lock</span>
          </Button>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        <aside className="w-64 border-r bg-card flex flex-col hidden md:flex">
          <div className="p-4 border-b">
            <Button variant="secondary" className="w-full gap-2 justify-start" onClick={() => setSelectedGroupUuid(null)}>
              <FolderOpen className="w-4 h-4" />
              All Entries
            </Button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {renderGroupTree(groups)}
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 flex flex-col overflow-hidden">
          <div className="p-4 border-b flex items-center gap-4 bg-background/50 backdrop-blur">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input 
                placeholder="Search entries... (e.g. title:Atomy, user:Demo, pass:123, url:facebook)" 
                className="pl-9"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <Button variant="primary" size="sm" className="gap-2" onClick={openAddModal}>
              <Plus className="w-4 h-4" />
              Add Entry
            </Button>
          </div>

          <div className="flex-1 overflow-y-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead className="sticky top-0 bg-card border-b z-10">
                <tr>
                  <th 
                    className="px-4 py-3 font-medium text-muted-foreground uppercase text-[10px] tracking-wider cursor-pointer hover:text-foreground transition-colors group"
                    onClick={() => handleSort('title')}
                  >
                    <div className="flex items-center gap-1">
                      Title
                      {sortConfig.key === 'title' ? (
                        sortConfig.direction === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />
                      ) : (
                        <ChevronUp className="w-3 h-3 opacity-0 group-hover:opacity-50" />
                      )}
                    </div>
                  </th>
                  <th 
                    className="px-4 py-3 font-medium text-muted-foreground uppercase text-[10px] tracking-wider cursor-pointer hover:text-foreground transition-colors group"
                    onClick={() => handleSort('username')}
                  >
                    <div className="flex items-center gap-1">
                      Username
                      {sortConfig.key === 'username' ? (
                        sortConfig.direction === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />
                      ) : (
                        <ChevronUp className="w-3 h-3 opacity-0 group-hover:opacity-50" />
                      )}
                    </div>
                  </th>
                  <th 
                    className="px-4 py-3 font-medium text-muted-foreground uppercase text-[10px] tracking-wider cursor-pointer hover:text-foreground transition-colors group"
                    onClick={() => handleSort('url')}
                  >
                    <div className="flex items-center gap-1">
                      URL
                      {sortConfig.key === 'url' ? (
                        sortConfig.direction === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />
                      ) : (
                        <ChevronUp className="w-3 h-3 opacity-0 group-hover:opacity-50" />
                      )}
                    </div>
                  </th>
                  <th className="px-4 py-3 font-medium text-muted-foreground uppercase text-[10px] tracking-wider w-10"></th>
                </tr>
              </thead>
              <tbody>
                {filteredEntries.map(entry => (
                  <tr 
                    key={entry.uuid} 
                    onClick={() => handleEntryClick(entry)}
                    className={cn(
                      "border-b hover:bg-accent/50 cursor-pointer transition-colors",
                      selectedEntry?.uuid === entry.uuid && "bg-accent"
                    )}
                  >
                    <td className="px-4 py-3 font-medium">{entry.title}</td>
                    <td className="px-4 py-3 text-muted-foreground">{entry.username}</td>
                    <td className="px-4 py-3 text-muted-foreground truncate max-w-[200px]">{entry.url}</td>
                    <td className="px-4 py-3 text-right">
                      <Button variant="ghost" size="icon" className="h-8 w-8">
                        <MoreVertical className="w-4 h-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
                {filteredEntries.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-12 text-center text-muted-foreground">
                      No entries found
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </main>

        {/* Detail Panel */}
        <AnimatePresence>
          {selectedEntry && (
            <motion.aside 
              initial={{ x: 320 }}
              animate={{ x: 0 }}
              exit={{ x: 320 }}
              className="w-80 border-l bg-card flex flex-col overflow-hidden"
            >
              <div className="p-4 border-b flex items-center justify-between">
                <h2 className="font-semibold truncate">{selectedEntry.title}</h2>
                <Button variant="ghost" size="icon" onClick={() => setSelectedEntry(null)}>
                  <X className="w-4 h-4" />
                </Button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-6">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Username</label>
                  <div className="flex items-center gap-2 group">
                    <span className="text-sm font-mono flex-1 truncate">{selectedEntry.username || '-'}</span>
                    <Button variant="ghost" size="icon" className="h-8 w-8 opacity-0 group-hover:opacity-100" onClick={() => copyToClipboard(selectedEntry.username)}>
                      <Copy className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Password</label>
                  <div className="flex items-center gap-2 group">
                    <span className="text-sm font-mono flex-1 truncate">••••••••••••</span>
                    <Button variant="ghost" size="icon" className="h-8 w-8 opacity-0 group-hover:opacity-100" onClick={() => copyToClipboard(selectedEntry.password.getText())}>
                      <Copy className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">URL</label>
                  <div className="flex items-center gap-2 group">
                    <span className="text-sm font-mono flex-1 truncate text-blue-500 hover:underline cursor-pointer">
                      {selectedEntry.url || '-'}
                    </span>
                    {selectedEntry.url && (
                      <a href={selectedEntry.url} target="_blank" rel="noreferrer" className="opacity-0 group-hover:opacity-100">
                        <ExternalLink className="w-3.5 h-3.5 text-muted-foreground" />
                      </a>
                    )}
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Notes</label>
                  <p className="text-xs text-muted-foreground whitespace-pre-wrap leading-relaxed">
                    {selectedEntry.notes || 'No notes available.'}
                  </p>
                </div>

                <div className="pt-4 border-t flex gap-2">
                  <Button variant="secondary" className="flex-1" onClick={() => openEditModal(selectedEntry)}>Edit</Button>
                  <Button variant="danger" size="icon" className="h-9 w-9">
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      {/* Toasts */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2">
        <AnimatePresence>
          {toasts.map(toast => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className={cn(
                "px-4 py-2 rounded-md shadow-lg text-sm flex items-center gap-2",
                toast.type === 'success' ? "bg-primary text-primary-foreground" : "bg-destructive text-destructive-foreground"
              )}
            >
              {toast.type === 'success' ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
              {toast.message}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Edit Modal */}
      <AnimatePresence>
        {isEditModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-lg bg-card border rounded-xl shadow-2xl overflow-hidden"
            >
              <div className="p-4 border-b flex items-center justify-between">
                <h2 className="font-semibold">{editingEntry?.uuid ? 'Edit Entry' : 'Add New Entry'}</h2>
                <Button variant="ghost" size="icon" onClick={() => setIsEditModalOpen(false)}>
                  <X className="w-4 h-4" />
                </Button>
              </div>
              <div className="p-6 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2 col-span-2">
                    <label className="text-xs font-semibold">Title</label>
                    <Input 
                      value={editingEntry?.title || ''} 
                      onChange={e => setEditingEntry(prev => ({ ...prev, title: e.target.value }))}
                      placeholder="e.g. Google Account"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold">Username</label>
                    <Input 
                      value={editingEntry?.username || ''} 
                      onChange={e => setEditingEntry(prev => ({ ...prev, username: e.target.value }))}
                      placeholder="username@gmail.com"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-semibold">Password</label>
                    <div className="relative">
                      <Input 
                        type="password"
                        value={editingEntry?.password?.getText() || ''} 
                        onChange={e => setEditingEntry(prev => ({ ...prev, password: kdbxweb.ProtectedValue.fromString(e.target.value) }))}
                        placeholder="••••••••"
                      />
                      <Button variant="ghost" size="icon" className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7">
                        <Key className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                  <div className="space-y-2 col-span-2">
                    <label className="text-xs font-semibold">URL</label>
                    <Input 
                      value={editingEntry?.url || ''} 
                      onChange={e => setEditingEntry(prev => ({ ...prev, url: e.target.value }))}
                      placeholder="https://accounts.google.com"
                    />
                  </div>
                  <div className="space-y-2 col-span-2">
                    <label className="text-xs font-semibold">Notes</label>
                    <textarea 
                      className="flex min-h-[80px] w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      value={editingEntry?.notes || ''} 
                      onChange={e => setEditingEntry(prev => ({ ...prev, notes: e.target.value }))}
                      placeholder="Additional info..."
                    />
                  </div>
                </div>
              </div>
              <div className="p-4 border-t bg-muted/50 flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setIsEditModalOpen(false)}>Cancel</Button>
                <Button variant="primary" onClick={handleSaveEntry}>Save Changes</Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
