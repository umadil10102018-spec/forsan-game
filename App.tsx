import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';

type GameState = 'cover' | 'questions_setup' | 'playing' | 'round_report' | 'leaderboard' | 'my_games';

interface Team {
  id: number;
  name: string;
  score: number;
  icon: string;
}

interface Question {
  id: number;
  round: number;
  text: string;
  image: string;
  options: string[];
  optionImages: string[];
  correct: number;
  hint: string;
  timeLimit: number;
}

interface TeamHelpState {
  fifty: boolean;
  time: boolean;
  double: boolean;
  hint: boolean;
}

type HelpType = keyof TeamHelpState;

interface SavedGameMeta {
  share_code: string;
  created_at: string;
  updated_at: string;
  game_data: {
    gameTitle?: string;
    teacherName?: string;
    className?: string;
    schoolName?: string;
    teams?: Team[];
    questions?: Question[];
  };
}

type CanvasEvent = React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>;

const convertToArabicNumbers = (str: string | number | null | undefined): string => {
  if (str === undefined || str === null) return '';
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(str).replace(/[0-9]/g, (w) => arabicDigits[parseInt(w, 10)]);
};

let globalAudioCtx: AudioContext | null = null;

const getAudioContext = (): AudioContext | null => {
  if (!globalAudioCtx) {
    const AudioContextClass =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioContextClass) {
      globalAudioCtx = new AudioContextClass();
    }
  }
  if (globalAudioCtx && globalAudioCtx.state === 'suspended') {
    globalAudioCtx.resume().catch(() => {});
  }
  return globalAudioCtx;
};

class BGMPlayer {
  isPlaying = false;
  intervalId: ReturnType<typeof setInterval> | null = null;
  step = 0;

  start() {
    if (this.isPlaying) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    this.isPlaying = true;
    this.step = 0;

    const bassline = [82.41, 82.41, 110.0, 82.41, 98.0, 98.0, 73.42, 110.0];
    const lead = [
      587.33, 0, 698.46, 0, 880.0, 783.99, 698.46, 587.33,
      659.25, 0, 783.99, 0, 880.0, 987.77, 880.0, 783.99,
    ];
    const kickPattern = [1, 0, 0, 1, 0, 0, 1, 0];

    this.intervalId = setInterval(() => {
      if (!this.isPlaying) return;
      const currentCtx = getAudioContext();
      if (!currentCtx) return;

      const now = currentCtx.currentTime;
      const s = this.step;

      const playKick = () => {
        const osc = currentCtx.createOscillator();
        const gain = currentCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(40, now + 0.12);
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(gain);
        gain.connect(currentCtx.destination);
        osc.start(now);
        osc.stop(now + 0.18);
      };

      const playHihat = () => {
        const noiseBuffer = currentCtx.createBuffer(1, currentCtx.sampleRate * 0.03, currentCtx.sampleRate);
        const output = noiseBuffer.getChannelData(0);
        for (let i = 0; i < noiseBuffer.length; i++) {
          output[i] = Math.random() * 2 - 1;
        }
        const whiteNoise = currentCtx.createBufferSource();
        whiteNoise.buffer = noiseBuffer;
        const noiseFilter = currentCtx.createBiquadFilter();
        noiseFilter.type = 'highpass';
        noiseFilter.frequency.value = 7000;
        const noiseGain = currentCtx.createGain();
        noiseGain.gain.setValueAtTime(0.05, now);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
        whiteNoise.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(currentCtx.destination);
        whiteNoise.start(now);
      };

      if (kickPattern[s % 8] === 1) playKick();
      if (s % 2 === 1) playHihat();

      const bassFreq = bassline[s % bassline.length];
      const bassOsc = currentCtx.createOscillator();
      const bassGain = currentCtx.createGain();
      const bassFilter = currentCtx.createBiquadFilter();
      bassOsc.type = 'sawtooth';
      bassOsc.frequency.value = bassFreq;
      bassFilter.type = 'lowpass';
      bassFilter.frequency.setValueAtTime(600, now);
      bassFilter.frequency.exponentialRampToValueAtTime(120, now + 0.14);
      bassFilter.Q.value = 6;
      bassGain.gain.setValueAtTime(0.16, now);
      bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      bassOsc.connect(bassFilter);
      bassFilter.connect(bassGain);
      bassGain.connect(currentCtx.destination);
      bassOsc.start(now);
      bassOsc.stop(now + 0.18);

      const leadFreq = lead[s % lead.length];
      if (leadFreq > 0) {
        const leadOsc = currentCtx.createOscillator();
        const leadGain = currentCtx.createGain();
        leadOsc.type = 'square';
        leadOsc.frequency.value = leadFreq;
        leadGain.gain.setValueAtTime(0.07, now);
        leadGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        leadOsc.connect(leadGain);
        leadGain.connect(currentCtx.destination);
        leadOsc.start(now);
        leadOsc.stop(now + 0.25);

        const harmOsc = currentCtx.createOscillator();
        const harmGain = currentCtx.createGain();
        harmOsc.type = 'sawtooth';
        harmOsc.frequency.value = leadFreq * 2;
        harmGain.gain.setValueAtTime(0.03, now);
        harmGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        harmOsc.connect(harmGain);
        harmGain.connect(currentCtx.destination);
        harmOsc.start(now);
        harmOsc.stop(now + 0.2);
      }

      this.step++;
    }, 160);
  }

  stop() {
    this.isPlaying = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }
}

const bgmInstance = new BGMPlayer();

const playSound = (type: string) => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (type === 'correct') {
      const chords = [
        [523.25, 659.25, 783.99],
        [659.25, 783.99, 1046.5],
        [783.99, 987.77, 1318.51],
      ];

      chords.forEach((chord, stepIdx) => {
        chord.forEach((freq) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + stepIdx * 0.1);
          gain.gain.setValueAtTime(0.18, now + stepIdx * 0.1);
          gain.gain.exponentialRampToValueAtTime(0.001, now + stepIdx * 0.1 + 0.4);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + stepIdx * 0.1);
          osc.stop(now + stepIdx * 0.1 + 0.45);
        });
      });
    } else if (type === 'wrong') {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'sawtooth';
      osc2.type = 'sawtooth';

      osc1.frequency.setValueAtTime(160, now);
      osc1.frequency.exponentialRampToValueAtTime(70, now + 0.5);

      osc2.frequency.setValueAtTime(150, now);
      osc2.frequency.exponentialRampToValueAtTime(60, now + 0.5);

      gain.gain.setValueAtTime(0.35, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.5);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.55);
      osc2.stop(now + 0.55);
    } else if (type === 'click') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(800, now);
      osc.frequency.exponentialRampToValueAtTime(300, now + 0.08);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    } else if (type === 'tick') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(1200, now);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    } else if (type === 'help') {
      const freqs = [350, 440, 554.37, 659.25, 880, 1108.73, 1318.51];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.04);
        gain.gain.setValueAtTime(0.22, now + idx * 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.04 + 0.3);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.04);
        osc.stop(now + idx * 0.04 + 0.35);
      });
    } else if (type === 'win') {
      const fanfare = [
        { f: 523.25, t: 0, d: 0.25 },
        { f: 659.25, t: 0.2, d: 0.25 },
        { f: 783.99, t: 0.4, d: 0.25 },
        { f: 1046.5, t: 0.6, d: 0.6 },
        { f: 880, t: 0.9, d: 0.25 },
        { f: 1046.5, t: 1.15, d: 1.2 },
      ];
      fanfare.forEach((item) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = item.f;
        gain.gain.setValueAtTime(0.3, now + item.t);
        gain.gain.exponentialRampToValueAtTime(0.001, now + item.t + item.d);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + item.t);
        osc.stop(now + item.t + item.d + 0.05);
      });
    }
  } catch (e) {
    console.log('Audio play issue:', e);
  }
};

const MathDisplay = ({ text }: { text: string | number | null | undefined }) => {
  if (text === undefined || text === null) return null;

  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

  const processedText = String(text)
    .replace(/²/g, '^٢')
    .replace(/³/g, '^٣')
    .replace(/⁴/g, '^٤');

  const regex = /(\^[-−+]?[0-9٠-٩a-zA-Zأ-ي]+)/g;
  const parts = processedText.split(regex);

  return (
    <span
      className="font-sans font-bold tracking-wide inline-flex items-baseline justify-center gap-0.5 leading-relaxed"
      dir="rtl"
    >
      {parts.map((part, index) => {
        if (!part) return null;

        if (part.startsWith('^')) {
          const rawExp = part.substring(1);
          const arabicExp = rawExp.replace(/[0-9]/g, (w) => arabicDigits[parseInt(w, 10)]);
          return (
            <span
              key={index}
              className="inline-block relative text-amber-300 font-black"
              style={{
                fontSize: '0.7em',
                lineHeight: '0',
                verticalAlign: 'top',
                position: 'relative',
                top: '-0.65em',
                marginRight: '-0.1em',
                marginLeft: '0.1em',
              }}
            >
              {arabicExp}
            </span>
          );
        }

        return <span key={index}>{convertToArabicNumbers(part)}</span>;
      })}
    </span>
  );
};

const generateShareCode = (): string => {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
};

export default function App() {
  const [gameState, setGameState] = useState<GameState>('cover');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPseudoFullscreen, setIsPseudoFullscreen] = useState(false);
  const [isBgmOn, setIsBgmOn] = useState(false);
  const [podiumVisible, setPodiumVisible] = useState([false, false, false]);
  const [animatedScores, setAnimatedScores] = useState<Record<number, number>>({});

  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [sharedCode, setSharedCode] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [savedGames, setSavedGames] = useState<SavedGameMeta[]>([]);
  const [isLoadingGames, setIsLoadingGames] = useState(false);
  const [deleteConfirmCode, setDeleteConfirmCode] = useState<string | null>(null);
  const [showLoadToast, setShowLoadToast] = useState(false);
  const currentShareCode = useRef<string | null>(null);

  const appContainerRef = useRef<HTMLDivElement>(null);

  const [gameTitle, setGameTitle] = useState('تحدي فرسان التعلم التعاوني');
  const [teacherName, setTeacherName] = useState('حنيفة البلوشي');
  const [className, setClassName] = useState('الصف التاسع - الثاني عشر');
  const [schoolName, setSchoolName] = useState('مدرسة الخنساء للبنات (٩-١٢)');

  const [teams, setTeams] = useState<Team[]>([
    { id: 1, name: 'الذكاء', score: 0, icon: '🧠' },
    { id: 2, name: 'العباقرة', score: 0, icon: '⚡' },
    { id: 3, name: 'المبدعات', score: 0, icon: '🌟' },
    { id: 4, name: 'الهندسة', score: 0, icon: '📐' },
    { id: 5, name: 'الرواد', score: 0, icon: '🚀' },
    { id: 6, name: 'التحدي', score: 0, icon: '🏆' },
  ]);

  const [questions, setQuestions] = useState<Question[]>([
    {
      id: 1,
      round: 1,
      text: 'إذا كانت المجموعة التعاونية تتكون من ٤ طالبات، وقمن بحل ٨ مسائل، فما متوسط المسائل لكل طالبة؟',
      image: '',
      options: ['مسألتان (٢)', '٤ مسائل', '٦ مسائل', 'مسألة واحدة'],
      optionImages: ['', '', '', ''],
      correct: 0,
      hint: 'اقسم عدد المسائل الإجمالي على عدد الطالبات.',
      timeLimit: 45,
    },
    {
      id: 2,
      round: 1,
      text: 'ما المقدار الناتج عند تبسيط العبارة الرياضية: (٣س + ٥س - ٢س) ؟',
      image: '',
      options: ['٦س', '٨س', '٤س', '٥س'],
      optionImages: ['', '', '', ''],
      correct: 0,
      hint: 'اجمع المعاملات المتشابهة لـ س.',
      timeLimit: 30,
    },
    {
      id: 3,
      round: 2,
      text: 'أوجد قيمة المتغير (س) في المعادلة التالية: ٢س + ٤ = ١٢',
      image: '',
      options: ['س = ٤', 'س = ٦', 'س = ٢', 'س = ٨'],
      optionImages: ['', '', '', ''],
      correct: 0,
      hint: 'اطرح ٤ من الطرفين ثم اقسم الناتج على ٢.',
      timeLimit: 45,
    },
    {
      id: 4,
      round: 2,
      text: 'ما هو حاصل ضرب العبارة: (س + ٣)(س - ٣) ؟',
      image: '',
      options: ['س² - ٩', 'س² + ٩', 'س² - ٦', 'س² + ٦س + ٩'],
      optionImages: ['', '', '', ''],
      correct: 0,
      hint: 'هذا هو الفرق بين مربعين.',
      timeLimit: 45,
    },
    {
      id: 5,
      round: 3,
      text: 'أوجد المساحة تحت المنحنى أو ناتج التكامل المحدد: ∫ (٢س) د س من ٠ إلى ٣',
      image: '',
      options: ['٩', '٦', '١٢', '٣'],
      optionImages: ['', '', '', ''],
      correct: 0,
      hint: 'تكامل ٢س هو س²، ثم عوض بالحدود العليا والسفلى.',
      timeLimit: 60,
    },
    {
      id: 6,
      round: 3,
      text: 'في الشكل الهندسي المتوازي الأضلاع، إذا كانت إحدى الزوايا ٧٠°، فما قياس الزاوية المجاورة لها؟',
      image: '',
      options: ['١١٠°', '٧٠°', '٩٠°', '١٨٠°'],
      optionImages: ['', '', '', ''],
      correct: 0,
      hint: 'الزاويتان المتجاورتان في متوازي الأضلاع متكاملتان (مجموعهما ١٨٠°).',
      timeLimit: 45,
    },
  ]);

  const [currentRound, setCurrentRound] = useState(1);
  const [currentTeamIndex, setCurrentTeamIndex] = useState(0);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [showTeamAnnouncement, setShowTeamAnnouncement] = useState(true);
  const [timeLeft, setTimeLeft] = useState(45);
  const [timerActive, setTimerActive] = useState(false);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);

  const [teamHelps, setTeamHelps] = useState<Record<number, TeamHelpState>>({});
  const [eliminatedOptions, setEliminatedOptions] = useState<number[]>([]);
  const [scoreMultiplier, setScoreMultiplier] = useState(1);
  const [hintMessage, setHintMessage] = useState('');

  const [isEraser, setIsEraser] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement>(null);

  const roundQuestions = questions.filter((q) => q.round === currentRound);
  const totalRounds = Math.max(...questions.map((q) => q.round), 1);

  const currentQIndexInRound = questions
    .filter((q) => q.round === currentRound)
    .findIndex((q) => q.id === questions[currentQuestionIndex]?.id);

  useEffect(() => {
    const handleFirstTouch = () => {
      getAudioContext();
    };
    window.addEventListener('click', handleFirstTouch, { once: true });
    window.addEventListener('touchstart', handleFirstTouch, { once: true });
    return () => {
      window.removeEventListener('click', handleFirstTouch);
      window.removeEventListener('touchstart', handleFirstTouch);
    };
  }, []);

  useEffect(() => {
    if (questions[currentQuestionIndex]) {
      setTimeLeft(questions[currentQuestionIndex].timeLimit);
    }
  }, [currentQuestionIndex, questions]);

  const toggleBgm = () => {
    playSound('click');
    if (isBgmOn) {
      bgmInstance.stop();
      setIsBgmOn(false);
    } else {
      getAudioContext();
      bgmInstance.start();
      setIsBgmOn(true);
    }
  };

  useEffect(() => {
    const canvas = bgCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let animationFrameId: number;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const symbols = ['⭐', '✨', '🏆', '🎯', '⚡', '💡', '💎', '👑'];
    const particles = Array.from({ length: 28 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      symbol: symbols[Math.floor(Math.random() * symbols.length)],
      size: Math.random() * 18 + 14,
      speedY: (Math.random() - 0.5) * 0.5,
      speedX: (Math.random() - 0.5) * 0.5,
      opacity: Math.random() * 0.4 + 0.2,
    }));

    interface Spark {
      x: number;
      y: number;
      vx: number;
      vy: number;
      alpha: number;
      color: string;
    }
    let fireworks: Spark[] = [];
    const createFirework = () => {
      const x = Math.random() * canvas.width;
      const y = Math.random() * (canvas.height * 0.5);
      const color = `hsl(${Math.random() * 360}, 100%, 60%)`;
      const sparks: Spark[] = [];
      for (let i = 0; i < 65; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 4 + 1.5;
        sparks.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 1,
          color,
        });
      }
      fireworks.push(...sparks);
    };

    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const grad1 = ctx.createRadialGradient(
        canvas.width * 0.2,
        0,
        10,
        canvas.width * 0.2,
        canvas.height,
        canvas.width * 0.5
      );
      grad1.addColorStop(0, 'rgba(245, 158, 11, 0.12)');
      grad1.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad1;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      particles.forEach((p) => {
        p.y += p.speedY;
        p.x += p.speedX;
        if (p.y < 0) p.y = canvas.height;
        if (p.y > canvas.height) p.y = 0;
        if (p.x < 0) p.x = canvas.width;
        if (p.x > canvas.width) p.x = 0;

        ctx.font = `${p.size}px sans-serif`;
        ctx.globalAlpha = p.opacity;
        ctx.fillText(p.symbol, p.x, p.y);
        ctx.globalAlpha = 1.0;
      });

      if (gameState === 'leaderboard') {
        if (Math.random() < 0.15) createFirework();

        fireworks.forEach((spark, index) => {
          spark.x += spark.vx;
          spark.y += spark.vy;
          spark.vy += 0.05;
          spark.alpha -= 0.012;

          if (spark.alpha > 0) {
            ctx.save();
            ctx.globalAlpha = Math.max(0, spark.alpha);
            ctx.fillStyle = spark.color;
            ctx.shadowBlur = 6;
            ctx.shadowColor = spark.color;
            ctx.beginPath();
            ctx.arc(spark.x, spark.y, 3.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0;
            ctx.restore();
          } else {
            fireworks.splice(index, 1);
          }
        });
      }

      animationFrameId = requestAnimationFrame(animate);
    };
    animate();

    return () => {
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(animationFrameId);
    };
  }, [gameState]);

  useEffect(() => {
    if (gameState !== 'leaderboard') {
      setPodiumVisible([false, false, false]);
      return;
    }
    const sorted = [...teams].sort((a, b) => b.score - a.score);
    const initScores: Record<number, number> = {};
    sorted.forEach((t) => { initScores[t.id] = 0; });
    setAnimatedScores(initScores);

    const t1 = setTimeout(() => setPodiumVisible((_p) => [_p[0], _p[1], true]), 400);
    const t2 = setTimeout(() => setPodiumVisible((_p) => [_p[0], true, _p[2]]), 950);
    const t3 = setTimeout(() => setPodiumVisible((_p) => [true, _p[1], _p[2]]), 1600);

    const duration = 1800;
    const steps = 50;
    let step = 0;
    const scoreTimer = setInterval(() => {
      step++;
      const progress = Math.min(step / steps, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next: Record<number, number> = {};
      sorted.forEach((t) => { next[t.id] = Math.round(t.score * eased); });
      setAnimatedScores(next);
      if (step >= steps) clearInterval(scoreTimer);
    }, duration / steps);

    return () => {
      clearTimeout(t1); clearTimeout(t2); clearTimeout(t3);
      clearInterval(scoreTimer);
    };
  }, [gameState, teams]);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    if (timerActive && timeLeft > 0 && !isAnswered) {
      timer = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 10 && prev > 1) playSound('tick');
          return prev - 1;
        });
      }, 1000);
    } else if (timeLeft === 0 && !isAnswered && timerActive) {
      setIsAnswered(true);
      setTimerActive(false);
      playSound('wrong');
    }
    return () => clearInterval(timer);
  }, [timerActive, timeLeft, isAnswered]);

  const toggleFullscreen = () => {
    playSound('click');
    const elem = appContainerRef.current || document.documentElement;

    if (!isFullscreen && !isPseudoFullscreen) {
      if (elem.requestFullscreen) {
        elem.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => setIsPseudoFullscreen(true));
      } else if ((elem as unknown as { webkitRequestFullscreen?: () => void }).webkitRequestFullscreen) {
        (elem as unknown as { webkitRequestFullscreen: () => void }).webkitRequestFullscreen();
        setIsFullscreen(true);
      } else {
        setIsPseudoFullscreen(true);
      }
    } else {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
      setIsFullscreen(false);
      setIsPseudoFullscreen(false);
    }
  };

  const handleAnswerSelect = (index: number) => {
    if (isAnswered || eliminatedOptions.includes(index)) return;
    setSelectedAnswer(index);
    setIsAnswered(true);
    setTimerActive(false);

    if (questions[currentQuestionIndex] && index === questions[currentQuestionIndex].correct) {
      playSound('correct');
      const points = 10 * scoreMultiplier;
      setTeams((prev) =>
        prev.map((t, idx) => (idx === currentTeamIndex ? { ...t, score: t.score + points } : t))
      );
    } else {
      playSound('wrong');
    }
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const nextTurn = () => {
    playSound('click');
    setSelectedAnswer(null);
    setIsAnswered(false);
    setEliminatedOptions([]);
    setScoreMultiplier(1);
    setHintMessage('');
    clearCanvas();

    const nextQIdx = currentQuestionIndex + 1;

    const currentQuestionObj = questions[currentQuestionIndex];
    const nextQuestionObj = questions[nextQIdx];

    const currentQRound = currentQuestionObj?.round || 1;
    const nextQRound = nextQuestionObj?.round || currentQRound + 1;

    if (nextQIdx < questions.length) {
      if (nextQRound > currentQRound) {
        setGameState('round_report');
      } else {
        setCurrentQuestionIndex(nextQIdx);
        setCurrentTeamIndex((prev) => (prev + 1) % teams.length);
        setShowTeamAnnouncement(true);
        setTimeLeft(questions[nextQIdx].timeLimit);
      }
    } else {
      setGameState('leaderboard');
      playSound('win');
    }
  };

  const startNextRoundFromReport = () => {
    playSound('click');
    const nextQIdx = currentQuestionIndex + 1;
    const nextRoundNum = questions[nextQIdx]?.round || currentRound + 1;

    setCurrentRound(nextRoundNum);
    setCurrentQuestionIndex(nextQIdx);
    setCurrentTeamIndex((prev) => (prev + 1) % teams.length);
    setTimeLeft(questions[nextQIdx]?.timeLimit || 45);
    setGameState('playing');
    setShowTeamAnnouncement(true);
  };

  const useHelp = (type: HelpType) => {
    playSound('help');
    if (!teams[currentTeamIndex] || !questions[currentQuestionIndex]) return;
    const teamId = teams[currentTeamIndex].id;
    const teamHelpState = teamHelps[teamId] || { fifty: false, time: false, double: false, hint: false };
    if (teamHelpState[type]) return;

    if (type === 'fifty') {
      const correctIdx = questions[currentQuestionIndex].correct;
      const wrongIndices = [0, 1, 2, 3].filter(
        (i) => i !== correctIdx && i < questions[currentQuestionIndex].options.length
      );
      setEliminatedOptions(wrongIndices.slice(0, 2));
    } else if (type === 'time') {
      setTimeLeft((prev) => prev + 15);
    } else if (type === 'double') {
      setScoreMultiplier(2);
    } else if (type === 'hint') {
      setHintMessage(
        questions[currentQuestionIndex].hint || 'استعينوا بالعمليات الحسابية الجماعية ومناقشة الحل مع المجموعة.'
      );
    }

    setTeamHelps({
      ...teamHelps,
      [teamId]: { ...teamHelpState, [type]: true },
    });
  };

  const uploadToStorage = async (file: File): Promise<string | null> => {
    const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
    const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
    const filePath = `game-images/${fileName}`;
    const { error: uploadError } = await supabase.storage
      .from('game-images')
      .upload(filePath, file, { cacheControl: '3600', upsert: false });
    if (uploadError) return null;
    const { data: urlData } = supabase.storage
      .from('game-images')
      .getPublicUrl(filePath);
    return urlData.publicUrl;
  };

  const deleteFromStorage = async (url: string) => {
    try {
      const urlObj = new URL(url);
      const pathMatch = urlObj.pathname.match(/\/game-images\/(.+)$/);
      if (pathMatch) {
        await supabase.storage.from('game-images').remove([pathMatch[1]]);
      }
    } catch {
      // ignore
    }
  };

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    qIndex: number,
    optIndex: number | null = null
  ) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const key = `${qIndex}-${optIndex ?? 'q'}`;
    setUploadingKey(key);
    try {
      const publicUrl = await uploadToStorage(file);
      if (!publicUrl) return;
      const updated = [...questions];
      if (optIndex !== null) {
        if (!updated[qIndex].optionImages) updated[qIndex].optionImages = ['', '', '', ''];
        updated[qIndex].optionImages[optIndex] = publicUrl;
      } else {
        updated[qIndex].image = publicUrl;
      }
      setQuestions(updated);
    } finally {
      setUploadingKey(null);
      e.target.value = '';
    }
  };

  const handleRemoveOptionImage = (qIndex: number, optIndex: number) => {
    const updated = [...questions];
    if (updated[qIndex].optionImages) {
      const oldUrl = updated[qIndex].optionImages[optIndex];
      updated[qIndex].optionImages[optIndex] = '';
      setQuestions(updated);
      if (oldUrl) deleteFromStorage(oldUrl);
    }
  };

  const handleRemoveQuestionImage = (qIndex: number) => {
    const updated = [...questions];
    const oldUrl = updated[qIndex].image;
    updated[qIndex].image = '';
    setQuestions(updated);
    if (oldUrl) deleteFromStorage(oldUrl);
  };

  const getEventPos = (e: CanvasEvent): { x: number; y: number } | null => {
    if ('touches' in e) {
      if (e.touches.length > 0) return { x: e.touches[0].clientX, y: e.touches[0].clientY };
      return null;
    }
    return { x: e.clientX, y: e.clientY };
  };

  const startDrawing = (e: CanvasEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    const pos = getEventPos(e);
    if (!pos) return;

    const x = (pos.x - rect.left) * scaleX;
    const y = (pos.y - rect.top) * scaleY;

    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
  };

  const draw = (e: CanvasEvent) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    const pos = getEventPos(e);
    if (!pos) return;

    const x = (pos.x - rect.left) * scaleX;
    const y = (pos.y - rect.top) * scaleY;

    if (isEraser) {
      ctx.clearRect(x - 15, y - 12, 30, 30);
    } else {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineTo(x, y);
      ctx.stroke();
    }
  };

  const stopDrawing = () => setIsDrawing(false);

  const currentQ = questions[currentQuestionIndex] || questions[0];
  const currentT = teams[currentTeamIndex] || teams[0];
  const activeTeamHelps = currentT
    ? teamHelps[currentT.id] || { fifty: false, time: false, double: false, hint: false }
    : { fifty: false, time: false, double: false, hint: false };
  const sortedTeams = [...teams].sort((a, b) => b.score - a.score);

  const handleSaveGame = async (mode: 'update' | 'new' = 'update') => {
    playSound('click');
    setIsSaving(true);
    setSaveMessage(null);

    const gameData = {
      gameTitle,
      teacherName,
      className,
      schoolName,
      teams: teams.map(({ score, ...rest }) => rest),
      questions,
    };

    try {
      let code = mode === 'new' ? null : currentShareCode.current;
      if (code) {
        const { error } = await supabase
          .from('saved_games')
          .update({ game_data: gameData, updated_at: new Date().toISOString() })
          .eq('share_code', code);
        if (error) throw error;
      } else {
        code = generateShareCode();
        const { error } = await supabase
          .from('saved_games')
          .insert({ share_code: code, game_data: gameData });
        if (error) throw error;
        currentShareCode.current = code;
      }

      setSharedCode(code);
      const shareUrl = `${window.location.origin}${window.location.pathname}?game=${code}`;
      setSaveMessage(shareUrl);
    } catch {
      setSaveMessage('error');
    } finally {
      setIsSaving(false);
    }
  };

  const copyShareLink = async () => {
    if (!saveMessage || saveMessage === 'error') return;
    try {
      await navigator.clipboard.writeText(saveMessage);
    } catch {
      // ignore
    }
  };

  const fetchSavedGames = async () => {
    setIsLoadingGames(true);
    try {
      const { data, error } = await supabase
        .from('saved_games')
        .select('share_code, game_data, created_at, updated_at')
        .order('updated_at', { ascending: false });
      if (error) throw error;
      setSavedGames((data || []) as SavedGameMeta[]);
    } catch {
      setSavedGames([]);
    } finally {
      setIsLoadingGames(false);
    }
  };

  const deleteSavedGame = async (code: string) => {
    const game = savedGames.find((g) => g.share_code === code);
    if (game?.game_data?.questions) {
      for (const q of game.game_data.questions) {
        if (q.image) await deleteFromStorage(q.image);
        if (q.optionImages) {
          for (const optImg of q.optionImages) {
            if (optImg) await deleteFromStorage(optImg);
          }
        }
      }
    }
    await supabase.from('saved_games').delete().eq('share_code', code);
    setSavedGames((prev) => prev.filter((g) => g.share_code !== code));
    setDeleteConfirmCode(null);
  };

  const startNewGame = () => {
    playSound('click');
    currentShareCode.current = null;
    setSharedCode(null);
    setSaveMessage(null);
    setGameTitle('');
    setTeacherName('');
    setClassName('');
    setSchoolName('');
    setTeams([
      { id: 1, name: 'المجموعة الأولى', score: 0, icon: '⭐' },
      { id: 2, name: 'المجموعة الثانية', score: 0, icon: '🚀' },
      { id: 3, name: 'المجموعة الثالثة', score: 0, icon: '🔥' },
    ]);
    setQuestions([{
      id: Date.now(),
      round: 1,
      text: '',
      image: '',
      options: ['', '', '', ''],
      optionImages: ['', '', '', ''],
      correct: 0,
      hint: '',
      timeLimit: 45,
    }]);
    setCurrentRound(1);
    setCurrentQuestionIndex(0);
    setCurrentTeamIndex(0);
    setTeamHelps({});
    setGameState('questions_setup');
    window.history.replaceState({}, document.title, window.location.pathname);
  };

  const loadGameByCode = async (code: string) => {
    setGameState('cover');
    setIsLoading(true);
    setLoadError(null);
    try {
      const { data, error } = await supabase
        .from('saved_games')
        .select('game_data')
        .eq('share_code', code)
        .maybeSingle();
      if (error) throw error;
      if (!data || !data.game_data) {
        setLoadError('لم يتم العثور على هذه اللعبة');
        setIsLoading(false);
        return;
      }
      const g = data.game_data as {
        gameTitle: string;
        teacherName: string;
        className: string;
        schoolName: string;
        teams: Team[];
        questions: Question[];
      };
      setGameTitle(g.gameTitle || 'تحدي فرسان التعلم التعاوني');
      setTeacherName(g.teacherName || '');
      setClassName(g.className || '');
      setSchoolName(g.schoolName || '');
      setTeams((g.teams || []).map((t) => ({ ...t, score: 0 })));  
      setQuestions(g.questions || []);
      currentShareCode.current = code;
      setSharedCode(code);
      setSaveMessage(null);
      setIsLoading(false);
      setShowLoadToast(true);
      setTimeout(() => setShowLoadToast(false), 4000);
    } catch {
      setLoadError('حدث خطأ أثناء تحميل اللعبة');
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const gameCode = params.get('game');
    if (!gameCode) return;

    setIsLoading(true);
    setLoadError(null);

    (async () => {
      try {
        const { data, error } = await supabase
          .from('saved_games')
          .select('game_data')
          .eq('share_code', gameCode)
          .maybeSingle();

        if (error) throw error;
        if (!data || !data.game_data) {
          setLoadError('لم يتم العثور على لعبة بهذا الرمز');
          setIsLoading(false);
          return;
        }

        const g = data.game_data as {
          gameTitle: string;
          teacherName: string;
          className: string;
          schoolName: string;
          teams: Team[];
          questions: Question[];
        };

        setGameTitle(g.gameTitle || 'تحدي فرسان التعلم التعاوني');
        setTeacherName(g.teacherName || '');
        setClassName(g.className || '');
        setSchoolName(g.schoolName || '');
        setTeams((g.teams || []).map((t) => ({ ...t, score: 0 })));
        setQuestions(g.questions || []);
        currentShareCode.current = gameCode;
        setSharedCode(gameCode);
        setIsLoading(false);
        setShowLoadToast(true);
        setTimeout(() => setShowLoadToast(false), 4000);
      } catch {
        setLoadError('حدث خطأ أثناء تحميل اللعبة');
        setIsLoading(false);
      }
    })();
  }, []);

  return (
    <div
      ref={appContainerRef}
      className={`min-h-screen bg-slate-950 text-white font-sans flex flex-col justify-between select-none relative p-3 sm:p-5 ${
        isPseudoFullscreen ? 'fixed inset-0 z-50 overflow-y-auto max-w-none' : 'max-w-7xl mx-auto overflow-x-visible'
      }`}
      dir="rtl"
    >
      <canvas ref={bgCanvasRef} className="fixed inset-0 pointer-events-none z-0" />

      {/* Header */}
      <header className="relative z-10 bg-slate-900/95 backdrop-blur border-2 border-amber-500/40 px-5 py-3.5 rounded-3xl shadow-2xl flex flex-col md:flex-row justify-between items-center gap-3">
        <div className="text-right flex-1">
          <div className="flex items-center gap-2">
            <span className="inline-block w-3 h-3 bg-red-500 rounded-full animate-ping flex-shrink-0"></span>
            <span className="text-amber-400 font-extrabold text-sm sm:text-lg tracking-wide flex items-center gap-1.5 break-words">
              <span className="flex-shrink-0">📺</span> {gameTitle}
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap mt-1.5">
            <span className="text-xs bg-amber-500/10 text-amber-300 border border-amber-500/30 px-2.5 py-1 rounded-xl font-bold">
              سلطنة عُمان - وزارة التعليم - {schoolName}
            </span>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-300 mt-1 font-semibold flex-wrap">
            <span className="text-emerald-400">👑 إعداد المعلمة: {teacherName}</span>
            <span className="text-slate-500">|</span>
            <span className="text-sky-300">🎓 {className}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap justify-center">
          <button
            onClick={toggleBgm}
            className={`px-3.5 py-2 rounded-2xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow border ${
              isBgmOn
                ? 'bg-amber-500 text-slate-950 border-amber-300 animate-pulse'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
            }`}
          >
            <span>{isBgmOn ? '🎵 الموسيقى: شغال' : '🔇 الموسيقى: متوقفة'}</span>
          </button>

          <button
            onClick={toggleFullscreen}
            className="px-4 py-2 bg-gradient-to-r from-slate-800 to-slate-900 hover:from-slate-700 hover:to-slate-800 border border-amber-500/50 rounded-2xl text-xs font-bold text-amber-300 shadow-lg transition flex items-center gap-1.5 cursor-pointer active:scale-95"
          >
            <span>📺</span> {isFullscreen || isPseudoFullscreen ? 'إلغاء ملء الشاشة' : 'عرض الشاشة الكاملة'}
          </button>
        </div>
      </header>

      {/* Cover Screen */}
      {isLoading && (
        <main className="relative z-10 flex-1 flex flex-col items-center justify-center p-4 text-center">
          <div className="bg-slate-900 border-2 border-amber-500/40 p-10 rounded-3xl shadow-2xl max-w-md w-full">
            <div className="animate-spin w-16 h-16 border-4 border-amber-500/30 border-t-amber-500 rounded-full mx-auto mb-4" />
            <p className="text-amber-300 font-bold text-sm">⏳ جاري تحميل اللعبة المحفوظة...</p>
          </div>
        </main>
      )}

      {loadError && !isLoading && (
        <main className="relative z-10 flex-1 flex flex-col items-center justify-center p-4 text-center">
          <div className="bg-slate-900 border-2 border-rose-500/40 p-10 rounded-3xl shadow-2xl max-w-md w-full">
            <span className="text-5xl block mb-4">⚠️</span>
            <p className="text-rose-300 font-bold text-sm mb-4">{loadError}</p>
            <button
              onClick={() => {
                setLoadError(null);
                window.history.replaceState({}, document.title, window.location.pathname);
              }}
              className="px-6 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-sm shadow-xl cursor-pointer"
            >
              العودة لصفحة جديدة
            </button>
          </div>
        </main>
      )}

      {gameState === 'cover' && !isLoading && !loadError && (
        <main className="relative z-10 flex-1 flex flex-col items-center justify-center p-4 text-center my-6">
          <div className="bg-gradient-to-b from-slate-900/95 to-slate-950/95 backdrop-blur p-8 sm:p-12 rounded-3xl border-2 border-amber-500/50 shadow-2xl max-w-3xl w-full relative">
            <div className="relative inline-block mb-3">
              <div className="absolute inset-0 rounded-full blur-2xl" style={{ background: 'radial-gradient(circle, rgba(251,191,36,0.4) 0%, transparent 70%)' }} />
              <div className="relative p-5 bg-amber-500/10 rounded-full border-2 border-amber-500/40">
                <span className="text-7xl block" style={{ filter: 'drop-shadow(0 0 12px rgba(251,191,36,0.8))' }}>🏆</span>
              </div>
            </div>

            <h2 className="text-2xl sm:text-4xl lg:text-5xl font-black text-amber-400 mb-3 leading-snug whitespace-normal" style={{ textShadow: '0 0 30px rgba(251,191,36,0.5), 0 2px 8px rgba(0,0,0,0.6)' }}>
              {gameTitle}
            </h2>

            <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl px-6 py-2.5 inline-block mb-6 shadow-inner">
              <p className="text-xs sm:text-sm text-slate-300 font-bold">
                إعداد المعلمة الفاضلة: <span className="text-amber-300">{teacherName}</span> |{' '}
                <span className="text-sky-300">{className}</span>
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
              <div className="bg-gradient-to-br from-amber-950/60 to-slate-800/90 p-4 rounded-2xl border border-amber-500/40 text-center shadow-lg hover:border-amber-400/70 transition">
                <span className="text-3xl mb-2 block">🥇</span>
                <span className="text-sm font-extrabold text-amber-300 block">الجولة الأولى</span>
                <span className="text-xs font-bold text-amber-400/70 block mt-1">أسئلة انطلاق المجموعات</span>
              </div>
              <div className="bg-gradient-to-br from-sky-950/60 to-slate-800/90 p-4 rounded-2xl border border-sky-500/40 text-center shadow-lg hover:border-sky-400/70 transition">
                <span className="text-3xl mb-2 block">⚡</span>
                <span className="text-sm font-extrabold text-sky-300 block">الجولة الثانية</span>
                <span className="text-xs font-bold text-sky-400/70 block mt-1">تحدي الذكاء والتفكير</span>
              </div>
              <div className="bg-gradient-to-br from-rose-950/60 to-slate-800/90 p-4 rounded-2xl border border-rose-500/40 text-center shadow-lg hover:border-rose-400/70 transition">
                <span className="text-3xl mb-2 block">🔥</span>
                <span className="text-sm font-extrabold text-rose-400 block">الجولة الثالثة</span>
                <span className="text-xs font-bold text-rose-400/70 block mt-1">جولة الحسم والتتويج</span>
              </div>
            </div>

            <div className="mb-8 bg-slate-950/80 p-4 rounded-2xl border border-slate-800 shadow-inner">
              <p className="text-xs text-slate-400 mb-3 font-bold">
                المجموعات المتنافسة المجهزة (<MathDisplay text={teams.length} />):
              </p>
              <div className="flex flex-wrap gap-2 justify-center">
                {teams.map((t) => (
                  <span
                    key={t.id}
                    className="bg-slate-800/90 border border-slate-700 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold text-emerald-400 shadow flex items-center gap-1.5"
                  >
                    <span>{t.icon}</span> {t.name}
                  </span>
                ))}
              </div>
            </div>

            {showLoadToast && (
              <div className="mb-4 bg-emerald-950/60 border border-emerald-500/40 rounded-xl px-4 py-2.5 inline-flex items-center gap-2 animate-pulse" style={{ animation: 'fadeIn 0.3s ease, fadeOut 0.5s ease 3.5s forwards' }}>
                <span className="text-emerald-400 text-xs font-bold">✅ تم تحميل لعبة محفوظة بنجاح</span>
              </div>
            )}

            <div className="flex flex-wrap justify-center gap-3 mb-4">
              <button
                onClick={() => {
                  playSound('click');
                  fetchSavedGames();
                  setGameState('my_games');
                }}
                className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 border border-sky-500/40 text-sky-300 font-bold rounded-xl text-xs shadow-lg transition cursor-pointer flex items-center gap-2"
              >
                <span>📚</span> ألعابي المحفوظة
              </button>
              <button
                onClick={startNewGame}
                className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 border border-emerald-500/40 text-emerald-300 font-bold rounded-xl text-xs shadow-lg transition cursor-pointer flex items-center gap-2"
              >
                <span>✨</span> لعبة جديدة تماماً
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-4">
              <button
                onClick={() => {
                  playSound('click');
                  if (!isBgmOn) toggleBgm();
                  setCurrentRound(1);
                  setCurrentQuestionIndex(0);
                  setCurrentTeamIndex(0);
                  setGameState('playing');
                  setShowTeamAnnouncement(true);
                }}
                className="flex-1 py-4 bg-gradient-to-r from-amber-500 via-amber-400 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black rounded-2xl text-lg shadow-2xl transition transform active:scale-95 cursor-pointer flex items-center justify-center gap-2"
              >
                <span>🚀</span> انطلاق برنامج المسابقات (الجولة ١)
              </button>
              <button
                onClick={() => {
                  playSound('click');
                  setGameState('questions_setup');
                }}
                className="py-4 px-6 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-amber-300 font-bold rounded-2xl text-sm shadow-xl transition cursor-pointer flex items-center justify-center gap-2"
              >
                <span>⚙️</span> إعدادات المسابقة وإضافة الصور والمجموعات
              </button>
            </div>
          </div>
        </main>
      )}

      {/* Setup View */}
      {gameState === 'questions_setup' && (
        <main className="relative z-10 flex-1 flex flex-col items-center justify-center p-4 my-4">
          <div className="bg-slate-900 border-2 border-slate-800 p-6 sm:p-8 rounded-3xl shadow-2xl max-w-4xl w-full max-h-[85vh] overflow-y-auto">
            <h3 className="text-2xl font-black text-amber-400 mb-4 text-center">
              ⚙️ إعدادات المسابقة والصور والمجموعات والأسئلة
            </h3>

            {sharedCode && (
              <div className="text-center mb-6">
                <span className="inline-block bg-sky-500/20 text-sky-300 border border-sky-500/40 px-3 py-1 rounded-full text-xs font-bold">
                  📂 أنت تعدّل لعبة محفوظة — احفظي تحديثاً أو نسخة جديدة
                </span>
              </div>
            )}

            {/* General Info */}
            <div className="mb-6 bg-slate-800/80 p-5 rounded-2xl border border-slate-700 space-y-4">
              <h4 className="text-sm font-extrabold text-amber-300 border-b border-slate-700 pb-2">
                ✏️ بيانات المسابقة والعنوان الرئيسي:
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">عنوان المسابقة الرئيسي:</label>
                  <input
                    type="text"
                    value={gameTitle}
                    onChange={(e) => setGameTitle(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs sm:text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">اسم المعلمة / المعدة:</label>
                  <input
                    type="text"
                    value={teacherName}
                    onChange={(e) => setTeacherName(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs sm:text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">الصف / المرحلة:</label>
                  <input
                    type="text"
                    value={className}
                    onChange={(e) => setClassName(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs sm:text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-300 block mb-1">المدرسة / الجهة:</label>
                  <input
                    type="text"
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs sm:text-sm text-white focus:border-amber-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Teams Management */}
            <div className="mb-6 bg-slate-800/80 p-5 rounded-2xl border border-slate-700">
              <div className="flex justify-between items-center mb-3 border-b border-slate-700 pb-2">
                <h4 className="text-sm font-extrabold text-amber-300">
                  👥 إدارة أسماء المجموعات والرموز التعبيرية:
                </h4>
                <button
                  onClick={() => {
                    const newId = teams.length ? Math.max(...teams.map((t) => t.id)) + 1 : 1;
                    const icons = ['⭐', '🚀', '👑', '🔥', '💎', '🎯', '⚡', '🧠', '🏆'];
                    const randomIcon = icons[Math.floor(Math.random() * icons.length)];
                    setTeams([...teams, { id: newId, name: `المجموعة ${teams.length + 1}`, score: 0, icon: randomIcon }]);
                  }}
                  className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition shadow cursor-pointer flex items-center gap-1"
                >
                  <span>+</span> إضافة مجموعة جديدة
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {teams.map((t, idx) => (
                  <div key={t.id} className="flex items-center gap-2 bg-slate-900 p-2.5 rounded-xl border border-slate-700">
                    <input
                      type="text"
                      value={t.icon}
                      onChange={(e) => {
                        const updated = [...teams];
                        updated[idx].icon = e.target.value;
                        setTeams(updated);
                      }}
                      className="w-10 text-center bg-slate-800 border border-slate-600 rounded-lg py-1 text-sm focus:outline-none"
                      title="رمز المجموعة"
                    />
                    <input
                      type="text"
                      value={t.name}
                      onChange={(e) => {
                        const updated = [...teams];
                        updated[idx].name = e.target.value;
                        setTeams(updated);
                      }}
                      className="flex-1 bg-transparent border-none text-xs sm:text-sm text-white px-1 focus:outline-none font-bold"
                      placeholder="اسم المجموعة"
                    />
                    {teams.length > 2 && (
                      <button
                        onClick={() => setTeams(teams.filter((_, i) => i !== idx))}
                        className="text-rose-400 hover:text-rose-300 p-1 font-bold text-xs bg-slate-800 rounded-lg border border-slate-700 hover:bg-rose-900/30 transition"
                        title="حذف المجموعة"
                      >
                        🗑️
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Questions Bank & Image Uploads */}
            <div className="space-y-6 mb-6">
              <div className="flex justify-between items-center border-b border-slate-700 pb-2">
                <h4 className="text-sm font-extrabold text-amber-300">
                  ❓ بنك الأسئلة وصور الأسئلة والخيارات:
                </h4>
                <button
                  onClick={() =>
                    setQuestions([
                      ...questions,
                      {
                        id: Date.now(),
                        round: 1,
                        text: '',
                        image: '',
                        options: ['', '', '', ''],
                        optionImages: ['', '', '', ''],
                        correct: 0,
                        hint: '',
                        timeLimit: 45,
                      },
                    ])
                  }
                  className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold transition shadow cursor-pointer flex items-center gap-1"
                >
                  <span>+</span> إضافة سؤال جديد
                </button>
              </div>

              {questions.map((q, qIdx) => (
                <div
                  key={q.id}
                  className="bg-slate-800/90 p-5 rounded-2xl border border-slate-700 space-y-4 shadow-lg"
                >
                  <div className="flex justify-between items-center flex-wrap gap-2 border-b border-slate-700/60 pb-3">
                    <span className="text-xs text-amber-300 font-black">
                      السؤال رقم <MathDisplay text={qIdx + 1} />
                    </span>

                    <div className="flex items-center gap-3 flex-wrap">
                      <div className="flex items-center gap-1.5 bg-slate-900 px-3 py-1.5 rounded-xl border border-sky-500/40">
                        <span className="text-xs text-sky-300 font-bold">🏆 الجولة:</span>
                        <select
                          value={q.round}
                          onChange={(e) => {
                            const updated = [...questions];
                            updated[qIdx].round = parseInt(e.target.value, 10);
                            setQuestions(updated);
                          }}
                          className="bg-slate-800 border border-slate-700 rounded-lg text-xs text-sky-300 px-2 py-1 font-bold focus:outline-none"
                        >
                          <option value={1}>الجولة الأولى (١)</option>
                          <option value={2}>الجولة الثانية (٢)</option>
                          <option value={3}>الجولة الثالثة (٣)</option>
                        </select>
                      </div>

                      <div className="flex items-center gap-1.5 bg-slate-900 px-3 py-1.5 rounded-xl border border-amber-500/40">
                        <span className="text-xs text-amber-300 font-bold">⏱️ الوقت:</span>
                        <select
                          value={q.timeLimit}
                          onChange={(e) => {
                            const updated = [...questions];
                            updated[qIdx].timeLimit = parseInt(e.target.value, 10);
                            setQuestions(updated);
                          }}
                          className="bg-slate-800 border border-slate-700 rounded-lg text-xs text-amber-300 px-2 py-1 font-bold focus:outline-none"
                        >
                          <option value={15}>١٥ ثانية</option>
                          <option value={30}>٣٠ ثانية</option>
                          <option value={45}>٤٥ ثانية</option>
                          <option value={60}>٦٠ ثانية</option>
                        </select>
                      </div>

                      {questions.length > 1 && (
                        <button
                          onClick={() => setQuestions(questions.filter((_, i) => i !== qIdx))}
                          className="text-xs text-rose-400 hover:text-rose-300 font-bold bg-rose-500/10 px-2.5 py-1.5 rounded-xl border border-rose-500/30 hover:bg-rose-500/20 transition cursor-pointer"
                        >
                          🗑️ حذف السؤال
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Question Text */}
                  <div>
                    <label className="text-xs text-slate-300 font-bold block mb-1">نص السؤال:</label>
                    <textarea
                      value={q.text}
                      onChange={(e) => {
                        const updated = [...questions];
                        updated[qIdx].text = e.target.value;
                        setQuestions(updated);
                      }}
                      placeholder="اكتب نَص السؤال هنا..."
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs sm:text-sm text-white focus:border-sky-400 focus:outline-none"
                      rows={2}
                    />
                  </div>

                  {/* Question Image Upload */}
                  <div className="bg-slate-900/80 p-3 rounded-xl border border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-amber-300">🖼️ صورة السؤال الرسمية:</span>
                      <label className="cursor-pointer bg-slate-800 hover:bg-slate-700 border border-slate-600 px-3 py-1.5 rounded-xl text-xs font-bold text-sky-300 transition inline-block">
                        {uploadingKey === `${qIdx}-q` ? '⏳ جاري الرفع...' : q.image ? '📷 تغيير صورة السؤال' : '📷 رفع صورة للسؤال'}
                        <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, qIdx)} disabled={uploadingKey !== null} />
                      </label>
                    </div>

                    {uploadingKey === `${qIdx}-q` && (
                      <div className="flex items-center gap-2 text-xs text-amber-300 font-bold">
                        <div className="animate-spin w-4 h-4 border-2 border-amber-500/30 border-t-amber-500 rounded-full" />
                        جاري رفع الصورة إلى السحابة...
                      </div>
                    )}

                    {q.image && (
                      <div className="flex items-center gap-3 bg-slate-950 p-1.5 rounded-lg border border-slate-800">
                        <img src={q.image} alt="صورة السؤال" className="h-12 w-12 object-cover rounded-lg border border-slate-700" />
                        <button
                          onClick={() => handleRemoveQuestionImage(qIdx)}
                          className="text-rose-400 hover:text-rose-300 text-xs font-bold px-2 py-1 bg-rose-500/10 rounded-md border border-rose-500/30"
                        >
                          حذف الصورة ✕
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Question Hint */}
                  <div>
                    <label className="text-xs text-slate-300 font-bold block mb-1">
                      💡 التلميح (تلميح المعلمة عند طلب المساعدة):
                    </label>
                    <input
                      type="text"
                      value={q.hint}
                      onChange={(e) => {
                        const updated = [...questions];
                        updated[qIdx].hint = e.target.value;
                        setQuestions(updated);
                      }}
                      placeholder="اكتب تلميح توضيحي للمجموعات..."
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2 text-xs text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  {/* Options & Option Images Upload */}
                  <div className="space-y-2 pt-2">
                    <label className="text-xs text-slate-300 font-bold block">
                      الخيارات الأربعة (حدد الإجابة الصحيحة برفغ الـ Radio):
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {q.options.map((opt, optIdx) => (
                        <div
                          key={optIdx}
                          className="bg-slate-900 p-3 rounded-xl border border-slate-700 flex flex-col gap-2"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="radio"
                              name={`correct-${qIdx}`}
                              checked={q.correct === optIdx}
                              onChange={() => {
                                const updated = [...questions];
                                updated[qIdx].correct = optIdx;
                                setQuestions(updated);
                              }}
                              className="w-4 h-4 cursor-pointer accent-amber-400"
                              title="تحديد كإجابة صحيحة"
                            />
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) => {
                                const updated = [...questions];
                                updated[qIdx].options[optIdx] = e.target.value;
                                setQuestions(updated);
                              }}
                              placeholder={`الخيار رقم ${optIdx + 1}`}
                              className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-white focus:outline-none"
                            />
                          </div>

                          {/* Image Upload for Choice Option */}
                          <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800">
                            <label className="cursor-pointer bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2 py-1 rounded-lg text-[11px] text-amber-300 font-bold transition">
                              {uploadingKey === `${qIdx}-${optIdx}` ? '⏳ جاري الرفع...' : `🖼️ ${q.optionImages[optIdx] ? 'تغيير صورة الخيار' : 'رفع صورة للخيار'}`}
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => handleImageUpload(e, qIdx, optIdx)}
                                disabled={uploadingKey !== null}
                              />
                            </label>

                            {uploadingKey === `${qIdx}-${optIdx}` && (
                              <div className="animate-spin w-4 h-4 border-2 border-amber-500/30 border-t-amber-500 rounded-full" />
                            )}

                            {q.optionImages[optIdx] && (
                              <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-md border border-slate-800">
                                <img
                                  src={q.optionImages[optIdx]}
                                  alt="خيار"
                                  className="h-7 w-7 object-cover rounded border border-slate-700"
                                />
                                <button
                                  onClick={() => handleRemoveOptionImage(qIdx, optIdx)}
                                  className="text-rose-400 hover:text-rose-300 text-[10px] font-bold px-1"
                                >
                                  ✕
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Save & Share Section */}
            <div className="mb-6 bg-gradient-to-br from-emerald-950/50 to-slate-800/80 p-5 rounded-2xl border border-emerald-500/40 space-y-3">
              <h4 className="text-sm font-extrabold text-emerald-300 border-b border-slate-700 pb-2">
                💾 حفظ اللعبة ومشاركة الرابط:
              </h4>
              <p className="text-xs text-slate-300 font-bold leading-relaxed">
                احفظي إعدادات اللعبة (الأسئلة، المجموعات، الخيارات) ثم انسخي الرابط وأرسليه عبر الواتساب. عند فتح الرابط في المدرسة، ستظهر كل الإعدادات جاهزة تلقائياً.
              </p>
              {saveMessage && saveMessage !== 'error' && (
                <div className="bg-slate-950 border border-emerald-500/40 rounded-xl p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="text-emerald-400 text-xs font-bold">✅ تم الحفظ! رابط المشاركة:</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={saveMessage}
                      className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] text-emerald-300 font-mono"
                    />
                    <button
                      onClick={copyShareLink}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition shadow cursor-pointer whitespace-nowrap"
                    >
                      نسخ الرابط
                    </button>
                  </div>
                </div>
              )}
              {saveMessage === 'error' && (
                <div className="bg-rose-950/50 border border-rose-500/40 rounded-xl p-3 text-rose-300 text-xs font-bold">
                  ❌ حدث خطأ أثناء الحفظ. تأكد من الاتصال بالإنترنت وحاول مرة أخرى.
                </div>
              )}
              {sharedCode ? (
                <div className="space-y-2">
                  <div className="bg-sky-950/40 border border-sky-500/30 rounded-xl p-2.5 text-center">
                    <p className="text-xs text-sky-200 font-bold">
                      هذه اللعبة محفوظة بالفعل. اختاري: تحديث نفس اللعبة أو حفظ نسخة جديدة برابط مختلف.
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      onClick={() => handleSaveGame('update')}
                      disabled={isSaving}
                      className="flex-1 py-3 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white font-black rounded-xl text-sm shadow-xl transition cursor-pointer disabled:opacity-50 disabled:cursor-wait flex items-center justify-center gap-2"
                    >
                      {isSaving ? '⏳ جاري الحفظ...' : '🔄 تحديث هذه اللعبة'}
                    </button>
                    <button
                      onClick={() => handleSaveGame('new')}
                      disabled={isSaving}
                      className="flex-1 py-3 bg-gradient-to-r from-sky-600 to-sky-500 hover:from-sky-500 hover:to-sky-400 text-white font-black rounded-xl text-sm shadow-xl transition cursor-pointer disabled:opacity-50 disabled:cursor-wait flex items-center justify-center gap-2"
                    >
                      {isSaving ? '⏳ جاري الحفظ...' : '💾 حفظ كنسخة جديدة'}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => handleSaveGame('new')}
                  disabled={isSaving}
                  className="w-full py-3 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white font-black rounded-xl text-sm shadow-xl transition cursor-pointer disabled:opacity-50 disabled:cursor-wait flex items-center justify-center gap-2"
                >
                  {isSaving ? '⏳ جاري الحفظ...' : '💾 حفظ اللعبة ومشاركتها'}
                </button>
              )}
            </div>

            {/* Bottom Action Bar */}
            <div className="sticky bottom-0 -mx-6 sm:-mx-8 -mb-6 sm:-mb-8 mt-2 bg-slate-900/95 backdrop-blur border-t-2 border-slate-700 px-6 sm:px-8 py-3 flex gap-3 items-center">
              <button
                onClick={() => {
                  playSound('click');
                  setGameState('cover');
                }}
                className="flex-1 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-sm shadow-xl cursor-pointer transition flex items-center justify-center gap-2"
              >
                <span>🏠</span> العودة للرئيسية
              </button>
              <button
                onClick={() =>
                  setQuestions([
                    ...questions,
                    {
                      id: Date.now(),
                      round: 1,
                      text: '',
                      image: '',
                      options: ['', '', '', ''],
                      optionImages: ['', '', '', ''],
                      correct: 0,
                      hint: '',
                      timeLimit: 45,
                    },
                  ])
                }
                className="flex-1 py-3 bg-slate-800 hover:bg-slate-700 text-emerald-400 font-bold rounded-xl text-xs border border-emerald-500/30 cursor-pointer shadow transition flex items-center justify-center gap-2"
              >
                <span>+</span> إضافة سؤال جديد
              </button>
            </div>
          </div>
        </main>
      )}

      {/* Gameplay View */}
      {gameState === 'playing' && (
        <div className="relative z-10 flex-1 flex flex-col justify-between max-w-5xl mx-auto w-full my-2">
          {showTeamAnnouncement && (
            <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-50 flex items-center justify-center p-4">
              <div className="bg-gradient-to-b from-slate-900 to-slate-950 border-2 border-amber-500 rounded-3xl p-8 max-w-md w-full text-center shadow-2xl">
                <span className="text-6xl mb-3 block animate-bounce">{currentT?.icon || '🧠'}</span>
                <span className="text-xs bg-amber-500/20 text-amber-300 border border-amber-500/40 px-3 py-1 rounded-full font-bold mb-2 inline-block">
                  الجولة <MathDisplay text={currentRound} />
                </span>
                <h3 className="text-xl font-bold text-amber-400 mb-1">السؤال الآن موجّه لمجموعة:</h3>
                <div className="bg-slate-800/90 border border-amber-500/50 py-4 px-5 rounded-2xl my-3 shadow-inner">
                  <span className="text-3xl font-black text-emerald-400">({currentT?.name})</span>
                </div>
                <div className="flex items-center justify-center gap-2 mb-2">
                  {roundQuestions.map((_, i) => (
                    <div
                      key={i}
                      className={`rounded-full transition-all duration-300 ${
                        i < currentQIndexInRound
                          ? 'w-2.5 h-2.5 bg-emerald-400'
                          : i === currentQIndexInRound
                          ? 'w-6 h-2.5 bg-amber-400 animate-pulse'
                          : 'w-2.5 h-2.5 bg-slate-700'
                      }`}
                    ></div>
                  ))}
                </div>
                <p className="text-xs text-slate-400 mb-2 font-bold">
                  السؤال <MathDisplay text={currentQIndexInRound + 1} /> من <MathDisplay text={roundQuestions.length} />
                </p>
                <button
                  onClick={() => {
                    playSound('click');
                    setShowTeamAnnouncement(false);
                    setTimerActive(true);
                  }}
                  className="w-full mt-2 py-4 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black rounded-2xl text-lg shadow-xl cursor-pointer"
                >
                  جاهزون للتحدي! 🚀
                </button>
              </div>
            </div>
          )}

          {/* Round Stage Progress */}
          <div className="bg-slate-900/90 border border-slate-800 p-3 rounded-2xl mb-4 shadow-xl">
            <div className="flex items-center gap-1 sm:gap-1.5">
              {Array.from({ length: totalRounds }, (_, i) => i + 1).map((r) => {
                const isActive = currentRound === r;
                const isPast = currentRound > r;
                const roundColors: Record<number, { active: string; past: string; line: string }> = {
                  1: { active: 'border-amber-400 bg-amber-500/20 text-amber-300', past: 'bg-amber-500 text-slate-950 border-amber-400', line: 'bg-amber-500' },
                  2: { active: 'border-sky-400 bg-sky-500/20 text-sky-300', past: 'bg-sky-500 text-slate-950 border-sky-400', line: 'bg-sky-500' },
                  3: { active: 'border-rose-400 bg-rose-500/20 text-rose-300', past: 'bg-rose-500 text-slate-950 border-rose-400', line: 'bg-rose-500' },
                };
                const c = roundColors[r] || roundColors[1];
                return (
                  <div key={r} className="flex items-center flex-1">
                    <div
                      className={`flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 rounded-xl border-2 font-black text-xs sm:text-sm transition-all duration-300 whitespace-nowrap ${
                        isActive ? `${c.active} shadow-lg scale-105` : isPast ? c.past : 'border-slate-700 text-slate-500 bg-slate-800/50'
                      }`}
                    >
                      {isActive && <span className="w-2 h-2 rounded-full bg-current animate-pulse"></span>}
                      <span>الجولة <MathDisplay text={r} /></span>
                    </div>
                    {r < totalRounds && (
                      <div className={`flex-1 h-0.5 mx-1 sm:mx-2 rounded-full transition-all duration-500 ${isPast ? c.line : 'bg-slate-700'}`}></div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Top Info Bar */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
            <div className="bg-slate-900/90 border-2 border-amber-500/60 p-3.5 rounded-2xl flex items-center justify-between shadow-xl">
              <div className="flex items-center gap-3">
                <span className="text-3xl">{currentT?.icon || '⭐'}</span>
                <div>
                  <span className="text-xs text-slate-400 block font-semibold">المجموعة الحالية:</span>
                  <span className="text-lg font-black text-amber-300">{currentT?.name}</span>
                </div>
              </div>
              <div className="bg-slate-800 px-3 py-1.5 rounded-xl border border-slate-700 text-center">
                <span className="text-xs text-slate-400 block">النقاط</span>
                <span className="text-base font-black text-emerald-400">
                  <MathDisplay text={currentT?.score} />
                </span>
              </div>
            </div>

            <div className="bg-slate-900/90 border-2 border-slate-700 p-3 rounded-2xl flex items-center justify-center gap-4 shadow-xl">
              <div className="flex flex-col items-center gap-1">
                <span className="text-xs text-slate-400 font-bold">الزمن المتبقي</span>
                <div className="relative w-16 h-16">
                  <svg className="w-full h-full" style={{ transform: 'rotate(-90deg)' }} viewBox="0 0 56 56">
                    <circle cx="28" cy="28" r="23" fill="none" stroke="#1e293b" strokeWidth="5" />
                    <circle
                      cx="28" cy="28" r="23" fill="none"
                      stroke={timeLeft <= 10 ? '#ef4444' : timeLeft <= 20 ? '#f59e0b' : '#34d399'}
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeDasharray={`${2 * Math.PI * 23}`}
                      strokeDashoffset={`${2 * Math.PI * 23 * (1 - timeLeft / (currentQ?.timeLimit || 45))}`}
                      style={{ transition: 'stroke-dashoffset 1s linear, stroke 0.4s ease' }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className={`text-base font-black leading-none ${timeLeft <= 10 ? 'text-rose-400 animate-pulse' : 'text-white'}`}>
                      <MathDisplay text={timeLeft} />
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-slate-900/90 border-2 border-sky-500/60 p-3.5 rounded-2xl flex items-center justify-between shadow-xl">
              <div>
                <span className="text-xs text-sky-300 block font-bold">
                  الجولة <MathDisplay text={currentRound} /> من <MathDisplay text={totalRounds} />
                </span>
                <span className="text-base font-black text-white">
                  السؤال <MathDisplay text={currentQIndexInRound + 1} /> من{' '}
                  <MathDisplay text={roundQuestions.length} />
                </span>
              </div>
              <div className="w-16 bg-slate-800 h-3 rounded-full overflow-hidden border border-slate-700">
                <div
                  className="bg-sky-400 h-full transition-all duration-300"
                  style={{ width: `${((currentQIndexInRound + 1) / roundQuestions.length) * 100}%` }}
                ></div>
              </div>
            </div>
          </div>

          {/* Help Powerups */}
          <div className="bg-slate-900/80 border border-slate-800 p-3 rounded-2xl mb-4 flex flex-wrap gap-2 items-center justify-between">
            <span className="text-xs font-bold text-amber-300 flex items-center gap-1">
              <span>⚡</span> وسائل المساعدة للمجموعة الحالية:
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => useHelp('fifty')}
                disabled={activeTeamHelps.fifty || isAnswered}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition shadow ${
                  activeTeamHelps.fifty
                    ? 'bg-slate-800 text-slate-600 border border-slate-700'
                    : 'bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer'
                }`}
              >
                ✂️ حذف إجابتين
              </button>
              <button
                onClick={() => useHelp('time')}
                disabled={activeTeamHelps.time || isAnswered}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition shadow ${
                  activeTeamHelps.time
                    ? 'bg-slate-800 text-slate-600 border border-slate-700'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                }`}
              >
                ⏳ +١٥ ثانية
              </button>
              <button
                onClick={() => useHelp('double')}
                disabled={activeTeamHelps.double || isAnswered}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition shadow ${
                  activeTeamHelps.double
                    ? 'bg-slate-800 text-slate-600 border border-slate-700'
                    : 'bg-amber-600 hover:bg-amber-500 text-white cursor-pointer'
                }`}
              >
                🔥 مضاعفة (2X)
              </button>
              <button
                onClick={() => useHelp('hint')}
                disabled={activeTeamHelps.hint || isAnswered}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition shadow ${
                  activeTeamHelps.hint
                    ? 'bg-slate-800 text-slate-600 border border-slate-700'
                    : 'bg-sky-600 hover:bg-sky-500 text-white cursor-pointer'
                }`}
              >
                💡 تلميح المعلمة
              </button>
            </div>
          </div>

          {hintMessage && (
            <div className="bg-sky-950/80 border border-sky-500/50 text-sky-200 p-3 rounded-2xl mb-4 text-xs font-bold flex items-center gap-2 animate-bounce">
              <span>💡</span>
              <span>
                تلميح المعلمة {teacherName}: {hintMessage}
              </span>
            </div>
          )}

          {/* Question Display Card */}
          <div className="bg-gradient-to-b from-slate-900/95 to-slate-950/95 border-2 border-slate-800 p-6 sm:p-8 rounded-3xl shadow-2xl mb-4 relative overflow-hidden">
            <div className="text-center mb-6">
              <h3 className="text-xl sm:text-2xl font-black text-white leading-relaxed mb-4">
                <MathDisplay text={currentQ.text} />
              </h3>

              {currentQ.image && (
                <div className="flex justify-center my-4">
                  <img
                    src={currentQ.image}
                    alt="Question Visual"
                    className="max-h-52 max-w-full object-contain rounded-2xl border-2 border-amber-500/50 shadow-2xl bg-slate-950 p-1"
                  />
                </div>
              )}
            </div>

            {/* Answer Options Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {currentQ.options.map((option, idx) => {
                const isEliminated = eliminatedOptions.includes(idx);
                const isCorrect = idx === currentQ.correct;
                const isSelected = selectedAnswer === idx;
                const optImg = currentQ.optionImages[idx];

                let btnStyle = 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-white';
                if (isAnswered) {
                  if (isCorrect) {
                    btnStyle = 'bg-emerald-600 border-emerald-400 text-white font-bold animate-pulse';
                  } else if (isSelected) {
                    btnStyle = 'bg-rose-600 border-rose-400 text-white';
                  } else {
                    btnStyle = 'bg-slate-900 opacity-40 border-slate-800 text-slate-500';
                  }
                } else if (isEliminated) {
                  btnStyle = 'bg-slate-900/50 opacity-20 border-slate-800 text-slate-600 cursor-not-allowed';
                }

                return (
                  <button
                    key={idx}
                    disabled={isAnswered || isEliminated}
                    onClick={() => handleAnswerSelect(idx)}
                    className={`p-4 rounded-2xl border-2 shadow-lg transition-all transform active:scale-95 flex flex-col sm:flex-row items-center justify-between text-right cursor-pointer gap-3 ${btnStyle}`}
                  >
                    <div className="flex items-center gap-3 w-full sm:w-auto">
                      <span className="w-8 h-8 rounded-xl bg-slate-900/80 border border-slate-700 flex items-center justify-center text-xs text-amber-300 shrink-0">
                        <MathDisplay text={idx + 1} />
                      </span>
                      <span className="text-base sm:text-lg font-extrabold flex-1">
                        <MathDisplay text={option} />
                      </span>
                    </div>

                    {optImg && (
                      <img
                        src={optImg}
                        alt={`Option ${idx + 1}`}
                        className="h-16 w-16 object-cover rounded-xl border border-slate-600 shrink-0 bg-slate-950 p-0.5"
                      />
                    )}

                    {isAnswered && isCorrect && <span className="text-xl">✓</span>}
                    {isAnswered && isSelected && !isCorrect && <span className="text-xl">✕</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive Scratchpad / Whiteboard */}
          <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-4 shadow-2xl mb-4">
            <div className="flex items-center justify-between mb-2 px-2">
              <span className="text-xs font-bold text-sky-400 flex items-center gap-1.5">
                <span>✏️</span> سبورة التفكير والملاحظات الجماعية:
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsEraser(!isEraser)}
                  className={`px-3 py-1 rounded-xl text-xs font-bold transition border ${
                    isEraser
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                  }`}
                >
                  {isEraser ? '🧹 المحاية مفعلة' : '✏️ قلم الرسم'}
                </button>
                <button
                  onClick={clearCanvas}
                  className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-rose-400 border border-slate-700 rounded-xl text-xs font-bold"
                >
                  مسح السبورة
                </button>
              </div>
            </div>

            <div className="relative w-full h-28 bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden touch-none cursor-crosshair">
              <canvas
                ref={canvasRef}
                width={800}
                height={200}
                onMouseDown={startDrawing}
                onMouseMove={draw}
                onMouseUp={stopDrawing}
                onMouseLeave={stopDrawing}
                onTouchStart={startDrawing}
                onTouchMove={draw}
                onTouchEnd={stopDrawing}
                className="w-full h-full"
              />
            </div>
          </div>

          {isAnswered && (
            <div className="flex justify-center mt-2">
              <button
                onClick={nextTurn}
                className="w-full sm:w-2/3 py-4 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-slate-950 font-black rounded-2xl text-lg shadow-2xl transition transform active:scale-95 cursor-pointer flex items-center justify-center gap-2"
              >
                <span>الانتقال للتحدي التالي</span> <span>➔</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Round Interim Report */}
      {gameState === 'round_report' && (
        <main className="relative z-10 flex-1 flex flex-col items-center justify-center p-4 my-6">
          <div className="bg-slate-900 border-2 border-amber-500/80 p-6 sm:p-10 rounded-3xl shadow-2xl max-w-3xl w-full text-center">
            <span className="text-5xl block mb-2 animate-bounce">📊</span>
            <span className="bg-amber-500/20 text-amber-300 border border-amber-500/40 px-4 py-1.5 rounded-2xl text-xs font-black inline-block mb-3">
              تقرير نهاية الجولة <MathDisplay text={currentRound} />
            </span>

            <h3 className="text-2xl sm:text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-amber-400 to-amber-500 mb-2">
              التقرير المرحلي للفرق والوسائل المتبقية
            </h3>
            <p className="text-xs text-slate-300 mb-6 font-semibold">
              استعدوا للانطلاق للـ (الجولة <MathDisplay text={currentRound + 1} />)! استغلوا وسائل المساعدة المتبقية بحكمة.
            </p>

            <div className="space-y-3 mb-8 text-right bg-slate-950 p-4 rounded-2xl border border-slate-800">
              {sortedTeams.map((team, idx) => {
                const teamHelp = teamHelps[team.id] || {
                  fifty: false,
                  time: false,
                  double: false,
                  hint: false,
                };
                const usedCount = Object.values(teamHelp).filter(Boolean).length;
                const remainingCount = 4 - usedCount;

                return (
                  <div
                    key={team.id}
                    className="bg-slate-900 p-3.5 rounded-xl border border-slate-800 flex flex-col gap-3"
                  >
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
                    <div className="flex items-center gap-3">
                      <span className="w-6 text-center text-amber-400 font-black text-xs">
                        #<MathDisplay text={idx + 1} />
                      </span>
                      <span className="text-2xl">{team.icon}</span>
                      <div>
                        <span className="text-base font-extrabold text-white block">{team.name}</span>
                        <span className="text-xs text-emerald-400 font-bold">
                          <MathDisplay text={team.score} /> نقطة
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] text-slate-400 font-bold ml-1">المتبقي:</span>
                      <span
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold ${
                          !teamHelp.fifty
                            ? 'bg-indigo-600/30 text-indigo-300 border border-indigo-500/40'
                            : 'bg-slate-800 text-slate-600 line-through'
                        }`}
                      >
                        50:50
                      </span>
                      <span
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold ${
                          !teamHelp.time
                            ? 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/40'
                            : 'bg-slate-800 text-slate-600 line-through'
                        }`}
                      >
                        +١٥ث
                      </span>
                      <span
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold ${
                          !teamHelp.double
                            ? 'bg-amber-600/30 text-amber-300 border border-amber-500/40'
                            : 'bg-slate-800 text-slate-600 line-through'
                        }`}
                      >
                        2X
                      </span>
                      <span
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold ${
                          !teamHelp.hint
                            ? 'bg-sky-600/30 text-sky-300 border border-sky-500/40'
                            : 'bg-slate-800 text-slate-600 line-through'
                        }`}
                      >
                        تلميح
                      </span>
                      <span className="text-xs font-bold text-amber-300 bg-slate-800 px-2 py-1 rounded-lg border border-slate-700">
                        <MathDisplay text={remainingCount} /> / ٤
                      </span>
                    </div>
                    </div>
                    {(() => {
                      const maxScore = Math.max(...sortedTeams.map((t) => t.score), 1);
                      const pct = Math.round((team.score / maxScore) * 100);
                      const barColor = idx === 0 ? 'from-amber-500 to-amber-300' : idx === 1 ? 'from-slate-400 to-slate-300' : idx === 2 ? 'from-amber-700 to-amber-600' : 'from-slate-600 to-slate-500';
                      return (
                        <div className="w-full">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[10px] text-slate-500 font-bold">شريط النقاط</span>
                            <span className="text-[10px] text-slate-400 font-bold"><MathDisplay text={pct} />٪</span>
                          </div>
                          <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden border border-slate-700">
                            <div
                              className={`h-full rounded-full bg-gradient-to-r ${barColor} transition-all duration-1000 ease-out`}
                              style={{ width: `${pct}%` }}
                            ></div>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                );
              })}
            </div>

            <button
              onClick={startNextRoundFromReport}
              className="w-full py-4 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black rounded-2xl text-lg shadow-2xl transition transform active:scale-95 cursor-pointer flex items-center justify-center gap-2"
            >
              <span>
                الانتقال إلى الجولة <MathDisplay text={currentRound + 1} />
              </span>{' '}
              <span>🚀</span>
            </button>
          </div>
        </main>
      )}

      {/* Final Leaderboard / Podium */}
      {gameState === 'leaderboard' && (
        <main className="relative z-10 flex-1 flex flex-col items-center justify-center p-4 text-center my-6">
          <div className="bg-gradient-to-b from-slate-900 to-slate-950 border-2 border-amber-500/60 p-8 sm:p-12 rounded-3xl shadow-2xl max-w-3xl w-full relative">
            <div className="flex justify-center items-center gap-3 mb-2">
              <span className="text-4xl animate-bounce">🎆</span>
              <span className="text-7xl block animate-bounce">👑</span>
              <span className="text-4xl animate-bounce">🎆</span>
            </div>

            <h2
              className="text-3xl sm:text-4xl font-black mb-2"
              style={{
                background: 'linear-gradient(135deg, #fde68a 0%, #f59e0b 40%, #fbbf24 60%, #fde68a 100%)',
                backgroundSize: '200% auto',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                animation: 'shimmer 3s linear infinite',
              }}
            >
              منصة تتويج فرسان التعلم التعاوني
            </h2>
            <p className="text-xs text-slate-300 mb-8 font-bold">
              {schoolName} - بإشراف المعلمة {teacherName}
            </p>

            <div className="flex justify-center items-end gap-4 sm:gap-6 mb-8" style={{ height: '230px' }}>
              {/* 2nd place */}
              {sortedTeams[1] && (
                <div
                  className="flex flex-col items-center flex-1 max-w-[130px]"
                  style={{
                    transform: podiumVisible[1] ? 'translateY(0)' : 'translateY(70px)',
                    opacity: podiumVisible[1] ? 1 : 0,
                    transition: 'transform 0.75s cubic-bezier(0.34,1.56,0.64,1), opacity 0.5s ease',
                  }}
                >
                  <span className="text-3xl mb-1">{sortedTeams[1].icon}</span>
                  <span className="text-xs font-extrabold text-slate-300 truncate w-full text-center">{sortedTeams[1].name}</span>
                  <span className="text-sm text-slate-200 font-black mb-2">
                    <MathDisplay text={animatedScores[sortedTeams[1].id] ?? sortedTeams[1].score} /> ن
                  </span>
                  <div
                    className="w-full rounded-t-2xl border-t-2 border-slate-400 flex flex-col items-center justify-center font-black text-white shadow-xl"
                    style={{ height: '120px', background: 'linear-gradient(to top, #475569, #94a3b8)' }}
                  >
                    <span className="text-2xl">🥈</span>
                    <span className="text-lg mt-1">٢</span>
                  </div>
                </div>
              )}

              {/* 1st place */}
              {sortedTeams[0] && (
                <div
                  className="flex flex-col items-center flex-1 max-w-[150px]"
                  style={{
                    transform: podiumVisible[0] ? 'translateY(0) scale(1)' : 'translateY(90px) scale(0.85)',
                    opacity: podiumVisible[0] ? 1 : 0,
                    transition: 'transform 0.85s cubic-bezier(0.34,1.56,0.64,1), opacity 0.6s ease',
                  }}
                >
                  <div className="relative" style={{ animation: podiumVisible[0] ? 'bounce 1s infinite' : 'none' }}>
                    <span className="text-5xl block">{sortedTeams[0].icon}</span>
                    {podiumVisible[0] && (
                      <span className="absolute -top-2 -right-2 text-lg" style={{ animation: 'spin 3s linear infinite' }}>✨</span>
                    )}
                  </div>
                  <span className="text-sm font-black text-amber-300 truncate w-full text-center mt-1">{sortedTeams[0].name}</span>
                  <span className="text-base text-amber-400 font-black mb-2">
                    <MathDisplay text={animatedScores[sortedTeams[0].id] ?? sortedTeams[0].score} /> نقطة
                  </span>
                  <div
                    className="w-full rounded-t-2xl border-t-2 border-amber-300 flex flex-col items-center justify-center font-black text-slate-950 shadow-2xl"
                    style={{
                      height: '160px',
                      background: 'linear-gradient(to top, #b45309, #f59e0b, #fde68a)',
                      boxShadow: podiumVisible[0] ? '0 0 35px 10px rgba(251,191,36,0.45), 0 0 80px 20px rgba(251,191,36,0.2)' : 'none',
                      transition: 'box-shadow 1.2s ease',
                    }}
                  >
                    <span className="text-3xl">👑</span>
                    <span className="text-2xl">🥇</span>
                    <span className="text-xl font-black">١</span>
                  </div>
                </div>
              )}

              {/* 3rd place */}
              {sortedTeams[2] && (
                <div
                  className="flex flex-col items-center flex-1 max-w-[130px]"
                  style={{
                    transform: podiumVisible[2] ? 'translateY(0)' : 'translateY(50px)',
                    opacity: podiumVisible[2] ? 1 : 0,
                    transition: 'transform 0.65s cubic-bezier(0.34,1.56,0.64,1), opacity 0.5s ease',
                  }}
                >
                  <span className="text-2xl mb-1">{sortedTeams[2].icon}</span>
                  <span className="text-xs font-extrabold text-slate-300 truncate w-full text-center">{sortedTeams[2].name}</span>
                  <span className="text-xs text-amber-600 font-black mb-2">
                    <MathDisplay text={animatedScores[sortedTeams[2].id] ?? sortedTeams[2].score} /> ن
                  </span>
                  <div
                    className="w-full rounded-t-2xl border-t-2 border-amber-700/80 flex flex-col items-center justify-center font-black shadow-xl"
                    style={{ height: '85px', background: 'linear-gradient(to top, #78350f, #92400e)', color: '#fbbf24' }}
                  >
                    <span className="text-xl">🥉</span>
                    <span className="text-base">٣</span>
                  </div>
                </div>
              )}
            </div>

            {/* Full rankings */}
            {sortedTeams.length > 3 && (
              <div className="mb-6 bg-slate-950/80 rounded-2xl border border-slate-800 overflow-hidden">
                <div className="text-xs font-bold text-slate-400 px-4 py-2 border-b border-slate-800">الترتيب الكامل للمجموعات</div>
                {sortedTeams.slice(3).map((team, i) => (
                  <div key={team.id} className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800/60 last:border-0">
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-slate-500 font-black w-5">{i + 4}</span>
                      <span className="text-base">{team.icon}</span>
                      <span className="text-sm font-bold text-slate-300">{team.name}</span>
                    </div>
                    <span className="text-sm font-black text-slate-400">
                      <MathDisplay text={animatedScores[team.id] ?? team.score} /> نقطة
                    </span>
                  </div>
                ))}
              </div>
            )}

            <button
              onClick={() => {
                playSound('click');
                setTeams(teams.map((t) => ({ ...t, score: 0 })));
                setCurrentRound(1);
                setCurrentQuestionIndex(0);
                setCurrentTeamIndex(0);
                setTeamHelps({});
                setGameState('cover');
              }}
              className="py-4 px-8 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black rounded-2xl text-base shadow-xl cursor-pointer"
            >
              إعادة المسابقة والتحدي 🔄
            </button>
          </div>
        </main>
      )}

      {/* My Games View */}
      {gameState === 'my_games' && (
        <main className="relative z-10 flex-1 flex flex-col items-center p-4 my-4">
          <div className="bg-slate-900 border-2 border-slate-800 p-6 sm:p-8 rounded-3xl shadow-2xl max-w-4xl w-full max-h-[85vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6 border-b border-slate-700 pb-4">
              <h3 className="text-2xl font-black text-amber-400 flex items-center gap-2">
                <span>📚</span> ألعابي المحفوظة
              </h3>
              <button
                onClick={() => {
                  playSound('click');
                  setGameState('cover');
                }}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-300 font-bold rounded-xl text-xs transition cursor-pointer"
              >
                ← العودة
              </button>
            </div>

            {isLoadingGames ? (
              <div className="flex flex-col items-center justify-center py-16">
                <div className="animate-spin w-12 h-12 border-4 border-amber-500/30 border-t-amber-500 rounded-full mb-4" />
                <p className="text-amber-300 font-bold text-sm">جاري تحميل الألعاب...</p>
              </div>
            ) : savedGames.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <span className="text-5xl mb-4 block">📦</span>
                <p className="text-slate-400 font-bold text-sm mb-4">لا توجد ألعاب محفوظة بعد</p>
                <button
                  onClick={startNewGame}
                  className="px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-sm shadow-xl transition cursor-pointer"
                >
                  ✨ إنشاء لعبة جديدة
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {savedGames.map((game) => {
                  const g = game.game_data;
                  const date = new Date(game.updated_at);
                  const dateStr = date.toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' });
                  const qCount = g.questions?.length || 0;
                  const tCount = g.teams?.length || 0;
                  const shareUrl = `${window.location.origin}${window.location.pathname}?game=${game.share_code}`;
                  return (
                    <div
                      key={game.share_code}
                      className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-amber-500/40 transition"
                    >
                      <div className="flex-1">
                        <h4 className="text-sm font-black text-amber-300 mb-1">
                          {g.gameTitle || 'لعبة بدون عنوان'}
                        </h4>
                        <div className="flex flex-wrap gap-3 text-xs text-slate-400 font-bold">
                          <span>📅 {dateStr}</span>
                          <span>❓ {convertToArabicNumbers(qCount)} سؤال</span>
                          <span>👥 {convertToArabicNumbers(tCount)} مجموعات</span>
                          {g.teacherName && <span>👩‍🏫 {g.teacherName}</span>}
                        </div>
                      </div>

                      {deleteConfirmCode === game.share_code ? (
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs text-rose-300 font-bold">تأكيد الحذف؟</span>
                          <button
                            onClick={() => deleteSavedGame(game.share_code)}
                            className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-bold transition cursor-pointer"
                          >
                            نعم، احذف
                          </button>
                          <button
                            onClick={() => setDeleteConfirmCode(null)}
                            className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-slate-300 rounded-lg text-xs font-bold transition cursor-pointer"
                          >
                            إلغاء
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            onClick={() => loadGameByCode(game.share_code)}
                            className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg text-xs font-black transition cursor-pointer"
                          >
                            🚀 فتح
                          </button>
                          <button
                            onClick={async () => {
                              try { await navigator.clipboard.writeText(shareUrl); } catch { /* ignore */ }
                            }}
                            className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-emerald-300 rounded-lg text-xs font-bold transition cursor-pointer"
                          >
                            📋 نسخ الرابط
                          </button>
                          <button
                            onClick={() => setDeleteConfirmCode(game.share_code)}
                            className="px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 rounded-lg text-xs font-bold border border-rose-500/30 transition cursor-pointer"
                          >
                            🗑️ حذف
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}

                <div className="pt-4 border-t border-slate-700">
                  <button
                    onClick={startNewGame}
                    className="w-full py-3 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white font-black rounded-xl text-sm shadow-xl transition cursor-pointer flex items-center justify-center gap-2"
                  >
                    <span>✨</span> إنشاء لعبة جديدة تماماً
                  </button>
                </div>
              </div>
            )}

            <div className="mt-6 bg-sky-950/40 border border-sky-500/30 rounded-xl p-4">
              <p className="text-xs text-sky-200 font-bold leading-relaxed">
                💡 كل لعبة لها رابط مستقل دائم. لا تختفي الألعاب القديمة عند إنشاء لعبة جديدة. استخدمي "فتح" لتحميل لعبة محفوظة، أو "نسخ الرابط" لمشاركتها عبر الواتساب.
              </p>
            </div>
          </div>
        </main>
      )}

      {/* Footer */}
      <footer className="relative z-10 text-center text-xs text-slate-500 pt-3 border-t border-slate-900 mt-2">
        <p>
          سلطنة عُمان - وزارة التعليم - {schoolName} | تصميم وإعداد المعلمة: {teacherName}
        </p>
      </footer>
    </div>
  );
}
