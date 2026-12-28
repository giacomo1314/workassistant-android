
import { useEffect, useState } from 'react';
import './index.css';

type Task = {
  id: number;
  title: string;
  subject: string;
  done: boolean;
  reminderAt?: string;
};

type Message = {
  role: 'user' | 'coach';
  text: string;
};

type MealId = 'breakfast' | 'lunch' | 'dinner';
type MealChoice = 'me' | 'parents';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

let deferredInstallPrompt: InstallPromptEvent | null = null;

window.addEventListener('beforeinstallprompt', (event: Event) => {
  event.preventDefault();
  deferredInstallPrompt = event as InstallPromptEvent;
  window.dispatchEvent(new Event('workassistant-installable'));
});

const reminders = [
  {
    time: '06:45',
    title: 'Buongiorno! 🌅',
    body: 'È ora di iniziare una nuova giornata. Buongiorno da WorkAssistant!',
  },
  {
    time: '07:00',
    title: 'È ora di colazione! 🥐',
    body: 'Buongiorno! Chi prepara la colazione oggi?',
  },
  {
    time: '14:00',
    title: 'È ora di pranzo! 🍝',
    body: 'È arrivato il momento di pranzo. Chi prepara da mangiare?',
  },
  {
    time: '19:30',
    title: 'È ora di cena! 🍽️',
    body: 'È arrivato il momento di cena. Chi prepara da mangiare?',
  },
];

const mealInfo: Record<MealId, { title: string; emoji: string; time: string }> = {
  breakfast: { title: 'Colazione', emoji: '🥐', time: '07:00' },
  lunch: { title: 'Pranzo', emoji: '🍝', time: '14:00' },
  dinner: { title: 'Cena', emoji: '🍽️', time: '19:30' },
};

function getDefaultReminderDate() {
  const date = new Date(Date.now() + 60 * 60 * 1000);
  date.setMinutes(0, 0, 0);

  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export default function App() {
  const [tab, setTab] = useState('home');

  const [tasks, setTasks] = useState<Task[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('coach-tasks') || '[]');
    } catch {
      return [];
    }
  });

  const [xp, setXp] = useState(() =>
    Number(localStorage.getItem('coach-xp') || 0)
  );

  const [newTask, setNewTask] = useState('');
  const [subject, setSubject] = useState('Matematica');

  const [taskReminderEnabled, setTaskReminderEnabled] = useState(false);
  const [taskReminderAt, setTaskReminderAt] = useState(getDefaultReminderDate);

  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'coach',
      text: 'Ciao! Sono WorkAssistant! 💙 Posso aiutarti con domande generali, studio, organizzazione e idee. Da dove iniziamo?',
    },
  ]);

  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [modelStatus, setModelStatus] = useState('AI pronta');

  const [mealChoices, setMealChoices] = useState<
    Partial<Record<MealId, MealChoice>>
  >({});

  const [notificationPermission, setNotificationPermission] = useState(() => {
    if (typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission;
  });

  const [canInstall, setCanInstall] = useState(
    () => deferredInstallPrompt !== null
  );

  const [isInstalled, setIsInstalled] = useState(() =>
    window.matchMedia('(display-mode: standalone)').matches
  );

  useEffect(() => {
    function checkInstallable() {
      setCanInstall(true);
    }

    window.addEventListener('workassistant-installable', checkInstallable);

    return () =>
      window.removeEventListener(
        'workassistant-installable',
        checkInstallable
      );
  }, []);

  async function installApp() {
    if (!deferredInstallPrompt) return;

    await deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;

    if (choice.outcome === 'accepted') {
      setIsInstalled(true);
    }

    deferredInstallPrompt = null;
    setCanInstall(false);
  }

  useEffect(() => {
    localStorage.setItem('coach-tasks', JSON.stringify(tasks));
  }, [tasks]);

  useEffect(() => {
    localStorage.setItem('coach-xp', String(xp));
  }, [xp]);

  // Controllo notifiche quotidiane e promemoria dei compiti.
  useEffect(() => {
    if (typeof Notification === 'undefined') return;

    function checkReminders() {
      if (Notification.permission !== 'granted') return;

      const now = new Date();

      const currentTime =
        String(now.getHours()).padStart(2, '0') +
        ':' +
        String(now.getMinutes()).padStart(2, '0');

      reminders.forEach((reminder) => {
        if (reminder.time !== currentTime) return;

        const dateKey = [
          now.getFullYear(),
          String(now.getMonth() + 1).padStart(2, '0'),
          String(now.getDate()).padStart(2, '0'),
        ].join('-');

        const storageKey = `workassistant-${dateKey}-${reminder.time}`;

        if (localStorage.getItem(storageKey)) return;

        localStorage.setItem(storageKey, 'sent');

        new Notification(reminder.title, {
          body: reminder.body,
          icon: '/icon.svg',
        });
      });

      tasks.forEach((task) => {
        if (task.done || !task.reminderAt) return;

        const reminderDate = new Date(task.reminderAt);

        if (Number.isNaN(reminderDate.getTime())) return;
        if (reminderDate.getTime() > now.getTime()) return;

        const storageKey = `workassistant-task-reminder-${task.id}`;

        if (localStorage.getItem(storageKey)) return;

        localStorage.setItem(storageKey, 'sent');

        new Notification('È ora di fare i compiti! 📚', {
          body: task.title,
          icon: '/icon.svg',
        });
      });
    }

    checkReminders();

    const interval = window.setInterval(checkReminders, 15000);

    return () => window.clearInterval(interval);
  }, [tasks]);

  async function enableNotifications() {
    if (typeof Notification === 'undefined') {
      setNotificationPermission('unsupported');
      return;
    }

    try {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);

      if (permission === 'granted') {
        new Notification('WorkAssistant è pronto! 💙', {
          body: 'Riceverai i tuoi promemoria quotidiani e quelli dei compiti.',
          icon: '/icon.svg',
        });
      }
    } catch {
      setNotificationPermission('error');
    }
  }

  const completed = tasks.filter((task) => task.done).length;
  const level = Math.floor(xp / 100) + 1;
  const progress = xp % 100;

  function addTask() {
    if (!newTask.trim()) return;

    let reminderAt: string | undefined;

    if (taskReminderEnabled) {
      const selectedDate = new Date(taskReminderAt);

      if (
        !taskReminderAt ||
        Number.isNaN(selectedDate.getTime()) ||
        selectedDate.getTime() <= Date.now()
      ) {
        alert('Scegli una data e un orario futuri per il promemoria.');
        return;
      }

      reminderAt = taskReminderAt;
    }

    setTasks((old) => [
      ...old,
      {
        id: Date.now(),
        title: newTask.trim(),
        subject,
        done: false,
        reminderAt,
      },
    ]);

    setNewTask('');
    setTaskReminderEnabled(false);
    setTaskReminderAt(getDefaultReminderDate());
  }

  function toggleTask(id: number) {
    const task = tasks.find((item) => item.id === id);
    if (!task) return;

    setTasks((old) =>
      old.map((item) =>
        item.id === id ? { ...item, done: !item.done } : item
      )
    );

    setXp((old) => Math.max(0, old + (task.done ? -20 : 20)));
  }

  function chooseMeal(meal: MealId, choice: MealChoice) {
    setMealChoices((old) => ({ ...old, [meal]: choice }));
  }

  function askForMealHelp(meal: MealId) {
    setMessage(
      `Mi dai qualche idea semplice per preparare ${mealInfo[meal].title.toLowerCase()}? Guidami passo dopo passo.`
    );
    setTab('coach');
  }

  // Invia la conversazione alla Netlify Function, che contatta Gemini.
  async function sendMessage() {
    const question = message.trim();

    if (!question || loading) return;

    setMessage('');
    setLoading(true);
    setModelStatus('Sto preparando la risposta...');

    const updatedMessages = [
      ...messages,
      { role: 'user' as const, text: question },
    ];

    setMessages(updatedMessages);

    const recentMessages = updatedMessages.slice(-8).map((item) => ({
      role: item.role === 'coach' ? 'assistant' : 'user',
      content: item.text,
    }));

    const conversation = [
      {
        role: 'system',
        content: `Sei WorkAssistant, un assistente AI utile, amichevole e intelligente.

Il tuo compito è aiutare l'utente con domande generali e attività quotidiane.

REGOLE IMPORTANTI:
- Rispondi sempre in italiano naturale e corretto.
- Rispondi esattamente alla domanda che ti viene fatta.
- Non inventare fatti, recensioni, persone o informazioni.
- Non aggiungere consigli che non c'entrano con la domanda.
- Non ripetere la domanda.
- Usa parole semplici e risposte abbastanza brevi.
- Se non sai qualcosa, dillo chiaramente.
- Non fingere di essere una persona umana.

PUOI AIUTARE CON:
- Domande generali su qualsiasi argomento.
- Compiti e studio, spiegando un passaggio alla volta.
- Organizzazione della giornata e promemoria.
- Idee per pasti e ricette semplici.
- Programmazione, tecnologia e creatività.

Se l'utente chiede "Come mi puoi aiutare?", spiega brevemente queste possibilità.
Se l'utente saluta, rispondi al saluto senza inventare altri argomenti.
Quando una domanda non è chiara, chiedi una spiegazione.
Quando dai ricette, ricorda di chiedere aiuto a un adulto per fornelli, forno e coltelli.

Sii concreto, naturale e gentile.`,
      },
      ...recentMessages,
    ];

    try {
      const response = await fetch('/.netlify/functions/gemini', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ messages: conversation }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Errore durante la richiesta AI.');
      }

      setMessages((old) => [
        ...old,
        {
          role: 'coach',
          text: data.answer || 'Non sono riuscito a preparare una risposta.',
        },
      ]);

      setModelStatus('AI pronta');
    } catch (error) {
      console.error('Errore WorkAssistant AI:', error);

      setMessages((old) => [
        ...old,
        {
          role: 'coach',
          text: 'Ho avuto un problema nel collegarmi a Gemini. Riprova tra poco.',
        },
      ]);

      setModelStatus('Errore AI');
    } finally {
      setLoading(false);
    }
  }

  function goHome() {
    setTab('home');
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span>✦</span> WORKASSISTANT
        </div>

        <div className="nav">
          {[
            ['home', '⌂', 'Home'],
            ['tasks', '✓', 'I miei compiti'],
            ['coach', '✧', 'WorkAssistant'],
            ['routine', '◷', 'Routine'],
            ['progress', '🏆', 'Progressi'],
          ].map(([id, icon, label]) => (
            <button
              key={id}
              className={tab === id ? 'nav-item active' : 'nav-item'}
              onClick={() => setTab(id)}
            >
              <span>{icon}</span>
              {label}
            </button>
          ))}
        </div>

        <div className="sidebar-bottom">
          <div className="level-small">⭐ Livello {level}</div>
          <p>Continua così!</p>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            {canInstall && !isInstalled && (
              <button className="install-button" onClick={installApp}>
                ↓ Installa app
              </button>
            )}

            {tab !== 'home' && (
              <button
                onClick={goHome}
                aria-label="Torna alla Home"
                title="Torna alla Home"
                style={{
                  border: 'none',
                  background: '#eef2ff',
                  color: '#3157c8',
                  borderRadius: '12px',
                  padding: '9px 13px',
                  fontSize: '22px',
                  cursor: 'pointer',
                }}
              >
                ←
              </button>
            )}

            <div className="mobile-brand">✦ WORKASSISTANT</div>
          </div>

          <div className="top-right">⭐ {xp} XP</div>
        </header>

        {tab === 'home' && (
          <section>
            <div className="welcome">
              <div className="eyebrow">IL TUO SPAZIO PERSONALE</div>
              <h1>
                Oggi puoi fare
                <br />
                <span>grandi cose.</span> 🚀
              </h1>
              <p>Non devi essere perfetto. Devi solo iniziare.</p>

              {canInstall && !isInstalled ? (
                <button className="primary" onClick={installApp}>
                  ↓ Installa WorkAssistant
                </button>
              ) : (
                <button className="primary" onClick={() => setTab('tasks')}>
                  Iniziamo! <span>→</span>
                </button>
              )}
            </div>

            <div className="stats">
              <div className="stat-card">
                <span>📚</span>
                <strong>{tasks.length}</strong>
                <small>Compiti totali</small>
              </div>
              <div className="stat-card">
                <span>✅</span>
                <strong>{completed}</strong>
                <small>Completati</small>
              </div>
              <div className="stat-card">
                <span>⭐</span>
                <strong>{xp}</strong>
                <small>Punti XP</small>
              </div>
            </div>

            <div className="section-heading">
              <div>
                <h2>La tua giornata</h2>
                <p>Un passo alla volta.</p>
              </div>
              <button className="text-button" onClick={() => setTab('tasks')}>
                Vedi tutti →
              </button>
            </div>

            <div className="task-preview">
              {tasks.filter((task) => !task.done).slice(0, 3).length === 0 ? (
                <p className="empty">
                  Nessun compito in sospeso. Aggiungine uno quando vuoi! ✨
                </p>
              ) : (
                tasks
                  .filter((task) => !task.done)
                  .slice(0, 3)
                  .map((task) => (
                    <div className="task-row" key={task.id}>
                      <span className="task-dot">○</span>
                      <div>
                        <strong>{task.title}</strong>
                        <small>{task.subject}</small>
                      </div>
                      <button
                        className="check-button"
                        onClick={() => toggleTask(task.id)}
                      >
                        ✓
                      </button>
                    </div>
                  ))
              )}
            </div>

            <div className="coach-banner">
              <div>
                <span>✧ IL TUO ASSISTENTE AI</span>
                <h2>Hai bisogno di una mano?</h2>
                <p>WorkAssistant è pronto ad aiutarti.</p>
              </div>
              <button onClick={() => setTab('coach')}>Parliamone →</button>
            </div>
          </section>
        )}

        {tab === 'tasks' && (
          <section>
            <div className="page-heading">
              <div className="eyebrow">ORGANIZZAZIONE</div>
              <h1>I miei compiti 📚</h1>
              <p>Ogni compito completato è una piccola vittoria.</p>
            </div>

            <div className="panel">
              <h2>Aggiungi un compito</h2>
              <input
                value={newTask}
                onChange={(event) => setNewTask(event.target.value)}
                placeholder="Es. Esercizi pagina 42..."
                onKeyDown={(event) => event.key === 'Enter' && addTask()}
              />

              <select
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
              >
                {[
                  'Matematica',
                  'Italiano',
                  'Inglese',
                  'Tedesco',
                  'Scienze',
                  'Storia',
                  'Geografia',
                  'Tecnologia',
                  'Altro',
                ].map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>

              <div
                style={{
                  marginTop: '16px',
                  padding: '14px',
                  borderRadius: '14px',
                  background: '#f5f6ff',
                }}
              >
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    cursor: 'pointer',
                    fontWeight: 600,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={taskReminderEnabled}
                    onChange={(event) =>
                      setTaskReminderEnabled(event.target.checked)
                    }
                    style={{ width: '18px', height: '18px' }}
                  />
                  🔔 Aggiungi un promemoria (facoltativo)
                </label>

                {taskReminderEnabled && (
                  <div style={{ marginTop: '14px' }}>
                    <label
                      htmlFor="task-reminder-date"
                      style={{ display: 'block', marginBottom: '8px' }}
                    >
                      Quando vuoi essere avvisato?
                    </label>
                    <input
                      id="task-reminder-date"
                      type="datetime-local"
                      min={getDefaultReminderDate()}
                      value={taskReminderAt}
                      onChange={(event) =>
                        setTaskReminderAt(event.target.value)
                      }
                    />
                    {notificationPermission !== 'granted' && (
                      <p className="disclaimer">
                        Per ricevere il promemoria devi prima attivare le
                        notifiche nella sezione Routine.
                      </p>
                    )}
                  </div>
                )}
              </div>

              <button className="primary full" onClick={addTask}>
                + Aggiungi compito
              </button>
            </div>

            <div className="section-heading">
              <div>
                <h2>La tua lista</h2>
                <p>
                  {completed} di {tasks.length} completati
                </p>
              </div>
            </div>

            <div className="task-preview">
              {tasks.length === 0 ? (
                <p className="empty">
                  Ancora nessun compito. Aggiungi il primo! 💪
                </p>
              ) : (
                tasks.map((task) => (
                  <div className="task-row" key={task.id}>
                    <button
                      className={
                        task.done ? 'check-button checked' : 'check-button'
                      }
                      onClick={() => toggleTask(task.id)}
                    >
                      {task.done ? '✓' : ''}
                    </button>

                    <div className="task-info">
                      <strong className={task.done ? 'done' : ''}>
                        {task.title}
                      </strong>
                      <small>{task.subject}</small>

                      {task.reminderAt && !task.done && (
                        <small style={{ color: '#5267c9' }}>
                          🔔{' '}
                          {new Date(task.reminderAt).toLocaleString('it-IT', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </small>
                      )}

                      {task.reminderAt && task.done && (
                        <small>✓ Promemoria annullato</small>
                      )}
                    </div>

                    <button
                      className="delete-button"
                      onClick={() =>
                        setTasks((old) =>
                          old.filter((item) => item.id !== task.id)
                        )
                      }
                    >
                      ×
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {tab === 'coach' && (
          <section>
            <div className="page-heading">
              <div className="eyebrow">IL TUO ASSISTENTE PERSONALE</div>
              <h1>WorkAssistant ✧</h1>
              <p>Parla con la tua AI e organizza le tue giornate.</p>
            </div>

            <div className="chat-panel">
              <div className="chat-header">
                <div className="avatar">✦</div>
                <div>
                  <strong>WorkAssistant</strong>
                  <small>{loading ? 'Sto pensando...' : modelStatus}</small>
                </div>
              </div>

              <div className="chat-messages">
                {messages.map((item, index) => (
                  <div key={index} className={'bubble ' + item.role}>
                    {item.text}
                  </div>
                ))}

                {loading && (
                  <div className="bubble coach">
                    WorkAssistant sta preparando la risposta... ⏳
                  </div>
                )}
              </div>

              <div className="chat-input">
                <input
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  onKeyDown={(event) =>
                    event.key === 'Enter' && sendMessage()
                  }
                  placeholder="Scrivi a WorkAssistant..."
                  disabled={loading}
                />
                <button
                  onClick={sendMessage}
                  disabled={loading || !message.trim()}
                >
                  {loading ? '…' : '➤'}
                </button>
              </div>

              <p className="disclaimer">
                WorkAssistant usa Gemini tramite una connessione sicura al
                server. La prima risposta potrebbe richiedere qualche secondo.
              </p>
            </div>
          </section>
        )}

        {tab === 'routine' && (
          <section>
            <div className="page-heading">
              <div className="eyebrow">LA TUA QUOTIDIANITÀ</div>
              <h1>La tua routine 🌅</h1>
              <p>WorkAssistant ti accompagna durante tutta la giornata.</p>
            </div>

            <div className="panel" style={{ marginBottom: '20px' }}>
              <h2>🔔 Le tue notifiche</h2>
              <p>Ricevi un promemoria ogni giorno, anche nel weekend.</p>

              {notificationPermission === 'granted' ? (
                <div className="success-message">
                  ✅ Notifiche attivate! WorkAssistant ti avviserà agli orari
                  programmati.
                </div>
              ) : notificationPermission === 'denied' ? (
                <p className="disclaimer">
                  Le notifiche sono bloccate dal browser. Puoi abilitarle dalle
                  impostazioni del sito.
                </p>
              ) : notificationPermission === 'unsupported' ? (
                <p className="disclaimer">
                  Questo browser non supporta le notifiche.
                </p>
              ) : (
                <button className="primary full" onClick={enableNotifications}>
                  Attiva notifiche 🔔
                </button>
              )}

              {notificationPermission === 'error' && (
                <p className="disclaimer">
                  Non è stato possibile attivare le notifiche. Riprova.
                </p>
              )}

              <div style={{ marginTop: '18px' }}>
                {reminders.map((reminder) => (
                  <div
                    key={reminder.time}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      padding: '9px 0',
                      borderBottom: '1px solid #eeeeee',
                    }}
                  >
                    <strong>{reminder.title}</strong>
                    <span>{reminder.time}</span>
                  </div>
                ))}
              </div>

              <p className="disclaimer">
                Le notifiche funzionano mentre WorkAssistant è aperto in una
                scheda del browser. Il computer deve essere acceso.
              </p>
            </div>

            {(['breakfast', 'lunch', 'dinner'] as MealId[]).map((meal) => {
              const info = mealInfo[meal];
              const choice = mealChoices[meal];

              return (
                <div
                  className="panel dinner-panel"
                  key={meal}
                  style={{ marginBottom: '20px' }}
                >
                  <div className="dinner-icon">{info.emoji}</div>
                  <div className="eyebrow">PROMEMORIA · {info.time}</div>
                  <h2>{info.title}</h2>
                  <p>Chi prepara {info.title.toLowerCase()} oggi?</p>

                  <div className="choice-buttons">
                    <button onClick={() => chooseMeal(meal, 'parents')}>
                      👨‍👩‍👦 La preparano i miei genitori
                    </button>
                    <button onClick={() => chooseMeal(meal, 'me')}>
                      👨‍🍳 La preparo io
                    </button>
                  </div>

                  {choice === 'parents' && (
                    <div className="success-message">
                      Perfetto! Buon{' '}
                      {meal === 'breakfast' ? 'a colazione' : 'appetito'}! 💙
                    </div>
                  )}

                  {choice === 'me' && (
                    <div style={{ marginTop: '16px' }}>
                      <h3>Vuoi qualche idea?</h3>
                      <p>
                        WorkAssistant può suggerirti qualcosa di semplice da
                        preparare.
                      </p>
                      <button
                        className="primary full"
                        onClick={() => askForMealHelp(meal)}
                      >
                        Chiedi idee a WorkAssistant →
                      </button>
                      <p className="disclaimer">
                        Per usare fornelli, forno e coltelli, chiedi aiuto a un
                        adulto.
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {tab === 'progress' && (
          <section>
            <div className="page-heading">
              <div className="eyebrow">I TUOI RISULTATI</div>
              <h1>Stai crescendo! 🏆</h1>
              <p>Ogni piccolo passo conta.</p>
            </div>

            <div className="panel level-panel">
              <div className="big-star">⭐</div>
              <div className="eyebrow">IL TUO LIVELLO</div>
              <h2>Livello {level}</h2>
              <strong>{xp} XP totali</strong>
              <div className="progress-track">
                <div style={{ width: `${progress}%` }} />
              </div>
              <p>{progress}/100 XP per il prossimo livello</p>
            </div>

            <div className="stats">
              <div className="stat-card">
                <span>✅</span>
                <strong>{completed}</strong>
                <small>Compiti completati</small>
              </div>
              <div className="stat-card">
                <span>📋</span>
                <strong>{tasks.length - completed}</strong>
                <small>Da completare</small>
              </div>
            </div>
          </section>
        )}

        <footer>WORKASSISTANT · Il tuo prossimo passo inizia qui.</footer>
      </main>

      <nav className="mobile-nav">
        {[
          ['home', '⌂'],
          ['tasks', '✓'],
          ['coach', '✧'],
          ['routine', '◷'],
          ['progress', '🏆'],
        ].map(([id, icon]) => (
          <button
            key={id}
            className={tab === id ? 'selected' : ''}
            onClick={() => setTab(id)}
          >
            {icon}
          </button>
        ))}
      </nav>
    </div>
  );
}
