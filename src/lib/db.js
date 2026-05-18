import localforage from 'localforage';
import { addDays, isBefore, startOfDay } from 'date-fns';

const choresDB = localforage.createInstance({
  name: 'TimerForHome',
  storeName: 'chores'
});

const logsDB = localforage.createInstance({
  name: 'TimerForHome',
  storeName: 'logs'
});

const suggestionsDB = localforage.createInstance({
  name: 'TimerForHome',
  storeName: 'suggestions'
});

export const DEFAULT_CHORES = [
  { id: 'def-1', name: '更換床單', category: '臥室', frequencyDays: 14, icon: 'bed' },
  { id: 'def-2', name: '清洗冷氣濾網', category: '客廳', frequencyDays: 90, icon: 'wind' },
  { id: 'def-3', name: '更換牙刷', category: '浴室', frequencyDays: 90, icon: 'smile' },
  { id: 'def-4', name: '清洗洗衣機槽', category: '浴室', frequencyDays: 30, icon: 'droplet' },
  { id: 'def-5', name: '翻轉床墊', category: '臥室', frequencyDays: 180, icon: 'rotate-cw' },
  { id: 'def-6', name: '整理冰箱', category: '廚房', frequencyDays: 30, icon: 'fridge' },
];

// Helper to generate a short id
const genId = () => Math.random().toString(36).substr(2, 9);

// --- Suggestions API ---
export async function getSuggestions() {
  const len = await suggestionsDB.length();
  if (len === 0) {
    for (const def of DEFAULT_CHORES) {
      await suggestionsDB.setItem(def.id, def);
    }
  }
  const suggestions = [];
  await suggestionsDB.iterate((value) => {
    suggestions.push(value);
  });
  return suggestions;
}

export async function addSuggestion(suggestion) {
  const id = `sug-${genId()}`;
  await suggestionsDB.setItem(id, { ...suggestion, id });
}

export async function deleteSuggestion(id) {
  await suggestionsDB.removeItem(id);
}

export async function updateSuggestion(id, updates) {
  const item = await suggestionsDB.getItem(id);
  if (item) {
    await suggestionsDB.setItem(id, { ...item, ...updates });
  }
}

// --- Chores API ---

export async function getChores() {
  const chores = [];
  await choresDB.iterate((value, key) => {
    chores.push(value);
  });
  return chores.sort((a, b) => new Date(a.nextDueDate) - new Date(b.nextDueDate));
}

export async function addChore({ name, category, frequencyDays, lastCompletedDate, assignee }) {
  const id = `chore-${genId()}`;
  const now = startOfDay(new Date());
  const baseDate = lastCompletedDate ? startOfDay(new Date(lastCompletedDate)) : now;
  
  const nextDueDate = addDays(baseDate, frequencyDays);

  const newChore = {
    id,
    name,
    category: category || '未分類',
    assignee: assignee || '全家',
    frequencyDays: Number(frequencyDays),
    nextDueDate: nextDueDate.toISOString(),
    createdAt: new Date().toISOString(),
    streak: 0,
    health: 100
  };

  await choresDB.setItem(id, newChore);
  return newChore;
}

export async function updateChore(id, updates) {
  const chore = await choresDB.getItem(id);
  if (!chore) throw new Error('Chore not found');
  
  if (updates.frequencyDays !== undefined) {
    updates.frequencyDays = Number(updates.frequencyDays);
    const newFreq = updates.frequencyDays;
    const oldFreq = Number(chore.frequencyDays);
    if (newFreq !== oldFreq) {
      const diff = newFreq - oldFreq;
      updates.nextDueDate = addDays(new Date(chore.nextDueDate), diff).toISOString();
    }
  }

  const updatedChore = { ...chore, ...updates };
  await choresDB.setItem(id, updatedChore);
  return updatedChore;
}

export async function deleteChore(id) {
  await choresDB.removeItem(id);
  // Optional: remove related logs
}

// --- Logs API ---

export async function getLogs(choreId) {
  const logs = [];
  await logsDB.iterate((value, key) => {
    if (value.choreId === choreId) {
      logs.push(value);
    }
  });
  return logs.sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt)); // newest first
}

export async function addLog({ choreId, completedAt, note, photoDataUrl }) {
  const logId = `log-${genId()}`;
  const logEntry = {
    id: logId,
    choreId,
    completedAt: completedAt || new Date().toISOString(),
    note: note || '',
    photoDataUrl: photoDataUrl || null, // Base64 compressed image
    createdAt: new Date().toISOString()
  };

  await logsDB.setItem(logId, logEntry);

  // After adding log, update the chore's nextDueDate and streak/health
  const chore = await choresDB.getItem(choreId);
  if (chore) {
    const completedDate = startOfDay(new Date(logEntry.completedAt));
    const isLate = isBefore(new Date(chore.nextDueDate), completedDate);
    
    let newStreak = chore.streak || 0;
    let newHealth = chore.health || 100;
    
    if (isLate) {
      newStreak = 0; // reset streak if late
      newHealth = Math.max(0, newHealth - 10); // penalize health
    } else {
      newStreak += 1;
      newHealth = Math.min(100, newHealth + 5);
    }

    const nextDueDate = addDays(completedDate, Number(chore.frequencyDays));
    
    await updateChore(choreId, {
      nextDueDate: nextDueDate.toISOString(),
      streak: newStreak,
      health: newHealth
    });
  }

  return logEntry;
}

// Snooze functionality
export async function snoozeChore(choreId, daysToSnooze = 2) {
  const chore = await choresDB.getItem(choreId);
  if (chore) {
    const nextDueDate = addDays(new Date(chore.nextDueDate), daysToSnooze);
    await updateChore(choreId, {
      nextDueDate: nextDueDate.toISOString()
    });
  }
}
