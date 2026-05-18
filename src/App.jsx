import { useState, useEffect } from 'react';
import { Home, PlusCircle, History, Settings, CheckCircle2, Moon, Camera, Pencil } from 'lucide-react';
import { getChores, addChore, updateChore, addLog, snoozeChore, getLogs, deleteChore, getSuggestions, addSuggestion, deleteSuggestion, updateSuggestion } from './lib/db';
import { differenceInDays, isBefore, startOfDay, format } from 'date-fns';

function App() {
  const [view, setView] = useState('dashboard'); // 'dashboard', 'add', 'history', 'edit', 'settings'
  const [chores, setChores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedChore, setSelectedChore] = useState(null);
  const [editingChore, setEditingChore] = useState(null);
  const [showLogModal, setShowLogModal] = useState(false);
  const [fontSize, setFontSize] = useState(localStorage.getItem('appFontSize') || '16px');

  useEffect(() => {
    document.documentElement.style.fontSize = fontSize;
  }, [fontSize]);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    const data = await getChores();
    setChores(data);
    setLoading(false);
  };

  const handleSnooze = async (id) => {
    await snoozeChore(id, 2);
    await loadData();
  };

  const calculateStatus = (nextDueDate) => {
    const today = startOfDay(new Date());
    const due = startOfDay(new Date(nextDueDate));
    const daysLeft = differenceInDays(due, today);

    if (daysLeft < 0) return { label: '已逾期', color: 'late', days: Math.abs(daysLeft), text: `逾期 ${Math.abs(daysLeft)} 天` };
    if (daysLeft === 0) return { label: '今天', color: 'soon', days: 0, text: '今天該做' };
    if (daysLeft <= 3) return { label: '即將到來', color: 'soon', days: daysLeft, text: `剩 ${daysLeft} 天` };
    return { label: '良好', color: 'good', days: daysLeft, text: `${daysLeft} 天後` };
  };

  // Gamification: Calculate total health
  const totalHealth = chores.length > 0 
    ? Math.round(chores.reduce((acc, c) => acc + (c.health || 100), 0) / chores.length)
    : 100;

  return (
    <>
      <div className="container">
        <header className="flex items-center justify-between mb-4 glass p-4" style={{ borderRadius: 'var(--radius-lg)' }}>
          <div>
            <h1 className="text-xl mb-1">智慧家事排程</h1>
            <div className="flex items-center gap-2">
              <span style={{ fontSize: '2rem' }}>
                {totalHealth >= 90 ? '🌳' : totalHealth >= 60 ? '🌿' : totalHealth >= 30 ? '🌱' : '🥀'}
              </span>
              <div className="text-sm text-muted">
                <p>居家植物</p>
                <p>健康度: <span className={totalHealth < 50 ? 'text-danger font-bold' : 'text-success font-bold'}>{totalHealth}%</span></p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button className="btn-primary" onClick={() => setView('add')} style={{ padding: '8px 16px', display: 'flex', gap: '4px', alignItems: 'center' }}>
              <PlusCircle size={18} /> 新增
            </button>
          </div>
        </header>

        {loading ? (
          <p className="text-center mt-4">載入中...</p>
        ) : (
          <main className="animate-fade-in">
            {view === 'dashboard' && (
              <Dashboard 
                chores={chores} 
                calculateStatus={calculateStatus} 
                onSnooze={handleSnooze}
                onLog={(chore) => {
                  setSelectedChore(chore);
                  setShowLogModal(true);
                }}
                onEdit={(chore) => {
                  setEditingChore(chore);
                  setView('edit');
                }}
              />
            )}
            {view === 'add' && <AddChore onBack={() => setView('dashboard')} onAdded={loadData} />}
            {view === 'edit' && editingChore && <EditChore chore={editingChore} onBack={() => setView('dashboard')} onSaved={loadData} />}
            {view === 'history' && <HistoryView chores={chores} />}
            {view === 'settings' && <SettingsView fontSize={fontSize} setFontSize={(size) => {
              setFontSize(size);
              localStorage.setItem('appFontSize', size);
            }} />}
          </main>
        )}
      </div>

      {showLogModal && selectedChore && (
        <LogModal 
          chore={selectedChore} 
          onClose={() => setShowLogModal(false)}
          onSaved={async () => {
            setShowLogModal(false);
            await loadData();
          }}
        />
      )}

      {/* Bottom Navigation */}
      <nav className="glass" style={{
        position: 'fixed', bottom: 0, left: 0, right: 0, 
        display: 'flex', justifyContent: 'space-around', padding: '16px',
        borderTop: '1px solid rgba(255,255,255,0.1)'
      }}>
        <button onClick={() => setView('dashboard')} style={{ color: view === 'dashboard' ? 'var(--primary)' : 'var(--text-muted)' }}>
          <Home size={24} />
          <div className="text-sm">首頁</div>
        </button>
        <button onClick={() => setView('history')} style={{ color: view === 'history' ? 'var(--primary)' : 'var(--text-muted)' }}>
          <History size={24} />
          <div className="text-sm">紀錄</div>
        </button>
        <button onClick={() => setView('settings')} style={{ color: view === 'settings' ? 'var(--primary)' : 'var(--text-muted)' }}>
          <Settings size={24} />
          <div className="text-sm">設定</div>
        </button>
      </nav>
    </>
  );
}

function Dashboard({ chores, calculateStatus, onSnooze, onLog, onEdit }) {
  if (chores.length === 0) {
    return (
      <div className="card text-center py-8">
        <p className="text-muted mb-4">目前還沒有家事，快來建立你的第一筆紀錄吧！</p>
      </div>
    );
  }

  // Group chores by category
  const categories = [...new Set(chores.map(c => c.category || '未分類'))];

  return (
    <div>
      {categories.map(category => (
        <div key={category} className="mb-6">
          <h2 className="text-lg font-bold mb-3 px-2 border-l-4 border-primary" style={{ borderColor: 'var(--primary)' }}>{category}</h2>
          {chores.filter(c => (c.category || '未分類') === category).map((chore, index) => {
            const status = calculateStatus(chore.nextDueDate);
            return (
              <div key={chore.id} className="card flex items-center justify-between animate-slide-up" style={{ animationDelay: `${index * 0.1}s` }}>
                <div className="flex items-center gap-4">
                  <div className={`status-indicator ${status.color}`}></div>
                  <div>
                    <h3 className="font-bold">{chore.name}</h3>
                    <p className="text-sm text-muted mb-1">
                      {status.text} (週期 {chore.frequencyDays} 天)
                    </p>
                    <div className="flex gap-2 mb-1">
                      <span className="tag" style={{ backgroundColor: '#e2e8f0', color: '#475569', fontSize: '10px' }}>👤 {chore.assignee || '全家'}</span>
                    </div>
                    {chore.streak > 0 && <p className="text-sm text-success" style={{ fontSize: '12px' }}>🔥 連續 {chore.streak} 次達標</p>}
                  </div>
                </div>
                
                <div className="flex gap-2">
                  <button 
                    onClick={() => onEdit(chore)}
                    style={{ padding: '8px', borderRadius: '50%', background: 'var(--bg-color)' }}
                    title="編輯家事"
                  >
                    <Pencil size={20} className="text-muted" />
                  </button>
                  <button 
                    onClick={() => onSnooze(chore.id)}
                    style={{ padding: '8px', borderRadius: '50%', background: 'var(--bg-color)' }}
                    title="順延2天"
                  >
                    <Moon size={20} className="text-muted" />
                  </button>
                  <button 
                    onClick={() => onLog(chore)}
                    className="btn-primary" 
                    style={{ padding: '8px', borderRadius: '50%' }}
                    title="打卡完成"
                  >
                    <CheckCircle2 size={20} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function AddChore({ onBack, onAdded }) {
  const [name, setName] = useState('');
  const [days, setDays] = useState(14);
  const [category, setCategory] = useState('未分類');
  const [assignee, setAssignee] = useState('全家');
  const [suggestions, setSuggestions] = useState([]);

  useEffect(() => {
    getSuggestions().then(setSuggestions);
  }, []);

  const categories = ['客廳', '臥室', '廚房', '浴室', '陽台', '其他', '未分類'];

  const handleAddDefault = async (def) => {
    await addChore({ name: def.name, category: def.category, frequencyDays: def.frequencyDays, assignee });
    onAdded();
    onBack();
  };

  const handleCustomAdd = async (e) => {
    e.preventDefault();
    if (!name) return;
    await addChore({ name, category, frequencyDays: days, assignee });
    onAdded();
    onBack();
  };

  return (
    <div className="animate-slide-up">
      <button onClick={onBack} className="mb-4 text-primary">← 返回</button>
      
      <div className="card mb-4">
        <h2 className="text-lg font-bold mb-4">從建議清單新增</h2>
        <div className="flex" style={{ flexWrap: 'wrap', gap: '8px' }}>
          {suggestions.map(def => (
            <button 
              key={def.id} 
              onClick={() => handleAddDefault(def)}
              className="glass" 
              style={{ padding: '8px 12px', borderRadius: 'var(--radius-full)', border: '1px solid var(--primary)', color: 'var(--primary)' }}
            >
              + {def.name} ({def.frequencyDays}天)
            </button>
          ))}
        </div>
      </div>

      <form className="card" onSubmit={handleCustomAdd}>
        <h2 className="text-lg font-bold mb-4">自訂家事</h2>
        <div className="mb-4">
          <label className="text-sm text-muted mb-2 block">家事名稱</label>
          <input value={name} onChange={e => setName(e.target.value)} placeholder="例如：洗窗戶" required />
        </div>
        <div className="mb-4">
          <label className="text-sm text-muted mb-2 block">分類</label>
          <select value={category} onChange={e => setCategory(e.target.value)}>
            {categories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
          </select>
        </div>
        <div className="mb-4">
          <label className="text-sm text-muted mb-2 block">負責人</label>
          <input value={assignee} onChange={e => setAssignee(e.target.value)} placeholder="例如：爸爸、全家" required />
        </div>
        <div className="mb-4">
          <label className="text-sm text-muted mb-2 block">週期 (天)</label>
          <input type="number" value={days} onChange={e => setDays(e.target.value)} min="1" required />
        </div>
        <button type="submit" className="btn-primary w-full">儲存</button>
      </form>
    </div>
  );
}

function EditChore({ chore, onBack, onSaved }) {
  const [name, setName] = useState(chore.name);
  const [days, setDays] = useState(chore.frequencyDays);
  const [category, setCategory] = useState(chore.category || '未分類');
  const [assignee, setAssignee] = useState(chore.assignee || '全家');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const categories = ['客廳', '臥室', '廚房', '浴室', '陽台', '其他', '未分類'];

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name) return;
    await updateChore(chore.id, { name, category, frequencyDays: Number(days), assignee });
    onSaved();
    onBack();
  };

  const handleDelete = async () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    await deleteChore(chore.id);
    onSaved();
    onBack();
  };

  return (
    <div className="animate-slide-up">
      <button onClick={onBack} className="mb-4 text-primary">← 返回</button>

      <form className="card" onSubmit={handleSave}>
        <h2 className="text-lg font-bold mb-4">編輯家事</h2>
        <div className="mb-4">
          <label className="text-sm text-muted mb-2 block">家事名稱</label>
          <input value={name} onChange={e => setName(e.target.value)} required />
        </div>
        <div className="mb-4">
          <label className="text-sm text-muted mb-2 block">分類</label>
          <select value={category} onChange={e => setCategory(e.target.value)}>
            {categories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
          </select>
        </div>
        <div className="mb-4">
          <label className="text-sm text-muted mb-2 block">負責人</label>
          <input value={assignee} onChange={e => setAssignee(e.target.value)} placeholder="例如：爸爸、全家" required />
        </div>
        <div className="mb-4">
          <label className="text-sm text-muted mb-2 block">週期 (天)</label>
          <input type="number" value={days} onChange={e => setDays(e.target.value)} min="1" required />
        </div>
        <button type="submit" className="btn-primary w-full mb-4">儲存修改</button>
        <button type="button" onClick={handleDelete} className="w-full text-danger font-bold" style={{ padding: '12px', background: 'transparent' }}>
          {confirmDelete ? '確定刪除 (點擊確認)' : '刪除此家事'}
        </button>
      </form>
    </div>
  );
}

function LogModal({ chore, onClose, onSaved }) {
  const [note, setNote] = useState('');
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [photo, setPhoto] = useState(null);
  const [saving, setSaving] = useState(false);

  const handlePhotoUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    // Very basic compression using canvas
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 800;
        const scaleSize = MAX_WIDTH / img.width;
        canvas.width = MAX_WIDTH;
        canvas.height = img.height * scaleSize;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
        setPhoto(dataUrl);
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async () => {
    setSaving(true);
    await addLog({
      choreId: chore.id,
      completedAt: new Date(date).toISOString(),
      note,
      photoDataUrl: photo
    });
    onSaved();
  };

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 50,
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px'
    }}>
      <div className="card w-full animate-slide-up" style={{ maxHeight: '90vh', overflowY: 'auto' }}>
        <h2 className="text-lg font-bold mb-2">紀錄：{chore.name}</h2>
        <p className="text-sm text-muted mb-4">好棒！你又完成了一項家事 🎉</p>
        
        <div className="mb-4">
          <label className="text-sm text-muted mb-2 block">實際完成日</label>
          <input type="date" value={date} onChange={e => setDate(e.target.value)} max={format(new Date(), 'yyyy-MM-dd')} />
        </div>

        <div className="mb-4">
          <label className="text-sm text-muted mb-2 block">心得備註 (選填)</label>
          <textarea value={note} onChange={e => setNote(e.target.value)} placeholder="例如：這次特別髒..." rows={3} />
        </div>

        <div className="mb-4">
          <label className="text-sm text-muted mb-2 block">照片 (選填)</label>
          {photo ? (
            <div style={{ position: 'relative' }}>
              <img src={photo} alt="Preview" style={{ width: '100%', borderRadius: 'var(--radius-md)' }} />
              <button onClick={() => setPhoto(null)} style={{ position: 'absolute', top: 8, right: 8, background: 'rgba(0,0,0,0.5)', color: 'white', padding: '4px 8px', borderRadius: '4px' }}>移除</button>
            </div>
          ) : (
            <label className="glass flex items-center justify-center gap-2" style={{ padding: '20px', borderRadius: 'var(--radius-md)', cursor: 'pointer', border: '1px dashed var(--primary)' }}>
              <Camera size={24} className="text-primary" />
              <span className="text-primary">拍照或上傳</span>
              <input type="file" accept="image/*" capture="environment" onChange={handlePhotoUpload} style={{ display: 'none' }} />
            </label>
          )}
        </div>

        <div className="flex gap-2 mt-6">
          <button onClick={onClose} className="w-full" style={{ padding: '12px', border: '1px solid var(--text-muted)', borderRadius: 'var(--radius-full)' }}>取消</button>
          <button onClick={handleSave} disabled={saving} className="btn-primary w-full">{saving ? '儲存中...' : '完成打卡'}</button>
        </div>
      </div>
    </div>
  );
}

function HistoryView({ chores }) {
  const [selectedChoreId, setSelectedChoreId] = useState(chores.length > 0 ? chores[0].id : null);
  const [logs, setLogs] = useState([]);

  useEffect(() => {
    if (selectedChoreId) {
      getLogs(selectedChoreId).then(setLogs);
    }
  }, [selectedChoreId]);

  if (chores.length === 0) {
    return <p className="text-center mt-8 text-muted">目前沒有任何家事項目</p>;
  }

  return (
    <div className="animate-fade-in">
      <div className="mb-4">
        <select value={selectedChoreId} onChange={(e) => setSelectedChoreId(e.target.value)} className="glass">
          {chores.map(c => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>

      <div>
        {logs.length === 0 ? (
          <p className="text-center text-muted mt-8">尚無打卡紀錄</p>
        ) : (
          logs.map(log => (
            <div key={log.id} className="card mb-4">
              <p className="font-bold mb-2">{format(new Date(log.completedAt), 'yyyy年MM月dd日')}</p>
              {log.note && <p className="text-sm text-muted mb-2">{log.note}</p>}
              {log.photoDataUrl && (
                <img src={log.photoDataUrl} alt="Record" style={{ width: '100%', borderRadius: 'var(--radius-md)', marginTop: '8px' }} />
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function SettingsView({ fontSize, setFontSize }) {
  const [suggestions, setSuggestions] = useState([]);
  const [newName, setNewName] = useState('');
  const [newDays, setNewDays] = useState(14);
  const [newCategory, setNewCategory] = useState('未分類');
  const [editId, setEditId] = useState(null);
  const categories = ['客廳', '臥室', '廚房', '浴室', '陽台', '其他', '未分類'];

  useEffect(() => {
    loadSuggestions();
  }, []);

  const loadSuggestions = async () => {
    const data = await getSuggestions();
    setSuggestions(data);
  };

  const handleAddOrUpdateSuggestion = async (e) => {
    e.preventDefault();
    if (!newName) return;
    if (editId) {
      await updateSuggestion(editId, { name: newName, category: newCategory, frequencyDays: newDays });
      setEditId(null);
    } else {
      await addSuggestion({ name: newName, category: newCategory, frequencyDays: newDays });
    }
    setNewName('');
    setNewDays(14);
    await loadSuggestions();
  };

  const handleEditClick = (def) => {
    setEditId(def.id);
    setNewName(def.name);
    setNewDays(def.frequencyDays);
    setNewCategory(def.category || '未分類');
  };

  const handleDeleteSuggestion = async (id) => {
    await deleteSuggestion(id);
    await loadSuggestions();
  };

  return (
    <div className="animate-fade-in card">
      <h2 className="text-xl font-bold mb-6">設定</h2>
      
      <div className="mb-6">
        <label className="text-sm font-bold mb-2 block">字體大小</label>
        <p className="text-sm text-muted mb-4">調整 App 內的預設文字大小，讓閱讀更舒適。</p>
        <div className="flex gap-2">
          <button 
            onClick={() => setFontSize('14px')}
            className={`glass w-full ${fontSize === '14px' ? 'btn-primary' : ''}`}
            style={{ padding: '10px', borderRadius: 'var(--radius-md)' }}
          >
            小 (Small)
          </button>
          <button 
            onClick={() => setFontSize('16px')}
            className={`glass w-full ${fontSize === '16px' ? 'btn-primary' : ''}`}
            style={{ padding: '10px', borderRadius: 'var(--radius-md)' }}
          >
            中 (Normal)
          </button>
          <button 
            onClick={() => setFontSize('18px')}
            className={`glass w-full ${fontSize === '18px' ? 'btn-primary' : ''}`}
            style={{ padding: '10px', borderRadius: 'var(--radius-md)' }}
          >
            大 (Large)
          </button>
        </div>
      </div>

      <div className="mb-6">
        <label className="text-sm font-bold mb-2 block">編輯家事建議清單</label>
        <p className="text-sm text-muted mb-4">這裡的項目會出現在新增家事時的「建議清單」中。</p>
        
        <form onSubmit={handleAddOrUpdateSuggestion} className="glass p-4 mb-4" style={{ borderRadius: 'var(--radius-md)', border: editId ? '1px solid var(--primary)' : '' }}>
          <div className="flex gap-2 mb-2">
            <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="名稱 (如：洗地毯)" required style={{ flex: 1 }} />
            <input type="number" value={newDays} onChange={e => setNewDays(e.target.value)} min="1" placeholder="天數" required style={{ width: '80px' }} />
          </div>
          <div className="flex gap-2">
            <select value={newCategory} onChange={e => setNewCategory(e.target.value)} style={{ flex: 1 }}>
              {categories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
            </select>
            {editId && (
              <button type="button" onClick={() => { setEditId(null); setNewName(''); setNewDays(14); }} style={{ padding: '8px 12px', borderRadius: 'var(--radius-full)' }}>取消</button>
            )}
            <button type="submit" className="btn-primary" style={{ padding: '8px 16px' }}>{editId ? '更新' : '新增'}</button>
          </div>
        </form>

        <div className="flex" style={{ flexDirection: 'column', gap: '8px' }}>
          {suggestions.map(def => (
            <div key={def.id} className="flex items-center justify-between p-2" style={{ borderBottom: '1px solid rgba(100,116,139,0.2)' }}>
              <div>
                <span className="font-bold">{def.name}</span>
                <span className="text-sm text-muted ml-2">{def.frequencyDays}天</span>
                <span className="text-sm text-muted ml-2">[{def.category || '未分類'}]</span>
              </div>
              <div>
                <button onClick={() => handleEditClick(def)} className="text-primary text-sm mr-4">編輯</button>
                <button onClick={() => handleDeleteSuggestion(def.id)} className="text-danger text-sm">刪除</button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mb-6">
        <label className="text-sm font-bold mb-2 block">關於此應用</label>
        <p className="text-sm text-muted">版本：1.0.0</p>
        <p className="text-sm text-muted">所有資料皆安全地儲存於您的瀏覽器本地端，不會上傳至雲端。</p>
      </div>
    </div>
  );
}

export default App;
