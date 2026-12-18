import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { Heart, MessageCircle, Send, VenetianMask } from 'lucide-react-native';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { BrandName } from '@/components/brand-name';
import { useTheme } from '@/lib/theme';
import { useSettings } from '@/providers/settings';

/** What the forms tell the character. */
interface Stage {
  /** Typing in an ordinary field: it reads along. */
  reading: (text: string) => void;
  /** The password field: both eyes shut, or one open while the password is shown. `null` = left the field. */
  secret: (shown: boolean | null) => void;
  /** Something was refused: it shakes its head. */
  oops: () => void;
}
/** "Log in to MinyMask", with the name in the logo's colours. */
export function StageTitle({ children, name }: { children: string; name?: string }) {
  const { c } = useTheme();
  const style = { fontSize: 25, fontWeight: '800' as const, letterSpacing: -0.6 };
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
      <Text style={[style, { color: c.foreground }]}>{children}{name ? ' ' : ''}</Text>
      {!!name && <BrandName name={name} style={style} />}
    </View>
  );
}

const StageContext = createContext<Stage>({ reading: () => {}, secret: () => {}, oops: () => {} });
export const useStage = () => useContext(StageContext);

/** "Be yourself. Or be no one." → one half for each side (same as the website's auth-stage.tsx). */
function splitTagline(tagline: string): [string, string] {
  const t = tagline.trim();
  const sentences = /^(.+?[.!?])\s+(.+)$/.exec(t);
  if (sentences) return [sentences[1]!, sentences[2]!];
  const words = t.split(/\s+/);
  const half = Math.ceil(words.length / 2);
  return [words.slice(0, half).join(' '), words.slice(half).join(' ')];
}

/** Two even lines: "Or be\nno one." */
function twoLines(t: string) {
  const words = t.split(/\s+/);
  let best = t, width = Infinity;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const longest = Math.max(...lines.map((l) => l.length));
    if (longest < width) { width = longest; best = lines.join('\n'); }
  }
  return best;
}

const FACE = 160;
const K = FACE / 200; // the drawings are 200 × 200
const PEEK = 130; // how much of the face shows above the card
const ROUND = 28;
const native = Platform.OS !== 'web';

interface Eyes { look: Animated.ValueXY; blink: Animated.Value; shut: [Animated.Value, Animated.Value] }

/** One pair of eyes (bare or through the mask): pupils follow, lids close. */
function EyePair({ eyes, masked }: { eyes: Eyes; masked?: boolean }) {
  return (
    <>
      {[74, 126].map((x, i) => {
        const shut = eyes.shut[i]!;
        const open = Animated.multiply(eyes.blink, shut.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }));
        const w = (masked ? 40 : 34) * K, h = (masked ? 24 : 38) * K, p = (masked ? 13 : 18) * K;
        return (
          <View key={x} style={{ position: 'absolute', left: x * K - w / 2, top: 111 * K - h / 2, width: w, height: h }}>
            <Animated.View style={{ position: 'absolute', left: 0, top: h / 2 - 8 * K, opacity: shut }}>
              <Svg width={w} height={16 * K} viewBox="0 0 40 16"><Path d="M4 3 Q20 17 36 3" fill="none" stroke={masked ? '#06251c' : '#2a1a5e'} strokeWidth={5.5} strokeLinecap="round" /></Svg>
            </Animated.View>
            <Animated.View style={{ width: w, height: h, alignItems: 'center', justifyContent: 'center', transform: [{ scaleY: open }] }}>
              {masked ? (
                <Svg width={w} height={h} viewBox="0 0 40 24" style={{ position: 'absolute' }}><Path d="M1 11 C7 -3 31 -3 39 13 C31 25 9 25 1 11Z" fill="#04100c" /></Svg>
              ) : (
                <View style={{ position: 'absolute', width: w, height: h, borderRadius: w / 2, backgroundColor: '#fff' }} />
              )}
              <Animated.View style={{ width: p, height: p, borderRadius: p / 2, backgroundColor: masked ? '#eafff7' : '#1b1440', transform: eyes.look.getTranslateTransform() }}>
                {!masked && <View style={{ position: 'absolute', right: 2, top: 2, width: p / 3, height: p / 3, borderRadius: p, backgroundColor: '#fff' }} />}
              </Animated.View>
            </Animated.View>
          </View>
        );
      })}
    </>
  );
}

function BareFace({ oh }: { oh: boolean }) {
  return (
    <Svg width={FACE} height={FACE} viewBox="0 0 200 200">
      <Circle cx={30} cy={114} r={14} fill="#f5b02e" />
      <Circle cx={170} cy={114} r={14} fill="#f5b02e" />
      <Rect x={30} y={32} width={140} height={168} rx={70} fill="#ffc53d" />
      <Path d="M138 44 C176 74 176 160 138 200 H170 V104 A70 72 0 0 0 138 44Z" fill="#f5b02e" />
      <Path d="M28 98 C18 44 58 14 98 20 C108 8 128 10 132 22 C164 28 182 62 172 100 C164 78 150 66 130 68 C112 50 84 52 68 68 C48 68 36 78 28 98Z" fill="#2a1a5e" />
      <Path d="M60 84 Q74 76 88 84 M112 84 Q126 76 140 84" fill="none" stroke="#2a1a5e" strokeWidth={5} strokeLinecap="round" />
      <Ellipse cx={52} cy={138} rx={11} ry={7} fill="#ff8f6b" />
      <Ellipse cx={148} cy={138} rx={11} ry={7} fill="#ff8f6b" />
      {oh ? <Ellipse cx={100} cy={149} rx={8} ry={10} fill="#7a1f3d" /> : <Path d="M80 140 Q100 147 120 140 Q116 163 100 163 Q84 163 80 140Z" fill="#7a1f3d" />}
    </Svg>
  );
}

/** The hood is wider than the head, so its drawing has 10 spare units on each side. */
function MaskedFace() {
  return (
    <Svg width={FACE * 1.1} height={FACE} viewBox="-10 0 220 200" style={{ marginLeft: -FACE * 0.05 }}>
      <Path d="M-2 200 C-4 92 34 2 100 2 C166 2 204 92 202 200Z" fill="#17614f" />
      <Path d="M100 2 C166 2 204 92 202 200 H172 C172 92 148 30 100 2Z" fill="#0f463a" />
      <Path d="M24 200 V110 C24 62 58 30 100 30 C142 30 176 62 176 110 V200Z" fill="#04100c" />
      <Path d="M34 92 C58 76 84 80 100 92 C116 80 142 76 166 92 C170 128 152 148 128 146 C113 145 107 134 100 130 C93 134 87 145 72 146 C48 148 30 128 34 92Z" fill="#22d3a0" />
      <Path d="M34 92 C58 76 84 80 100 92 C116 80 142 76 166 92 L166 98 C142 83 116 87 100 99 C84 87 58 83 34 98Z" fill="#8ff5d6" />
    </Svg>
  );
}

function Hand({ side, color, shade }: { side: 'left' | 'right'; color: string; shade: string }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: -12, [side]: '50%', [side === 'left' ? 'marginLeft' : 'marginRight']: -132, flexDirection: 'row', gap: 2 }}>
      {[23, 26, 23].map((h, i) => (
        <View key={i} style={{ width: 14, height: h, borderRadius: 7, backgroundColor: shade, overflow: 'hidden' }}>
          <View style={{ width: 11, height: h, borderRadius: 7, backgroundColor: color }} />
        </View>
      ))}
    </View>
  );
}

/** The same person, with and without a name: the two halves of one card, which move on together (same texts as the website). */
/** Both posts of a pair (two short lines, so no post leaves an empty one), then loves, comments and shares of each. */
const POSTS = [
  [['First week at work,', 'loving it!'], ['I cried in the', 'office today.'], ['1M', '12K', '3K'], ['5M', '48K', '9K']],
  [['Best weekend', 'with my friends!'], ['I felt alone in', 'that crowd.'], ['3M', '30K', '8K'], ['9M', '95K', '7K']],
  [["I'm totally fine,", 'thanks!'], ["I'm not fine.", 'I say it here.'], ['2M', '24K', '5K'], ['8M', '60K', '9K']],
] as const;

const UNDER = 24;
function Sample({ anon, turn }: { anon?: boolean; turn: number }) {
  const { c } = useTheme();
  const { width } = useWindowDimensions(); // smallest phones: no room for shares beside the character's head
  const ink = anon ? '#eafff7' : '#17133a';
  const at = turn % POSTS.length;
  const post = POSTS[at]!;
  const [loves, comments, shares] = post[anon ? 3 : 2];
  const [taps, setTaps] = useState<number[]>(POSTS.map(() => 0)); // per post
  const [pop] = useState(() => new Animated.Value(1));
  const [say] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!turn) return;
    say.setValue(0);
    Animated.timing(say, { toValue: 1, duration: 450, delay: anon ? 220 : 0, useNativeDriver: native }).start();
  }, [anon, say, turn]);
  const like = () => {
    setTaps((t) => t.map((n, i) => (i === at ? n + 1 : n)));
    pop.setValue(0.6);
    Animated.spring(pop, { toValue: 1, speed: 20, bounciness: 18, useNativeDriver: native }).start();
  };
  return (
    <View
      style={[
        { paddingTop: 11, paddingBottom: 10, backgroundColor: anon ? '#0f3a2f' : '#fff' },
        // UNDER: each half runs past the line, so no gap opens when the card moves
        anon ? { borderTopRightRadius: 18, borderBottomRightRadius: 18, paddingLeft: UNDER + 12, paddingRight: 12 } : { borderTopLeftRadius: 18, borderBottomLeftRadius: 18, paddingLeft: 12, paddingRight: UNDER + 10 },
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
        <View style={{ width: 29, height: 29, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: anon ? '#22d3a0' : c.primary }}>
          {anon ? <VenetianMask size={15} color="#04100c" /> : <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>S</Text>}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ color: anon ? '#22d3a0' : ink, fontWeight: '700', fontSize: 12 }}>{anon ? 'Anonymous' : 'Somaya Tabassom'}</Text>
          <Text numberOfLines={1} style={{ color: ink, opacity: 0.6, fontSize: 10.5 }}>{anon ? 'No name, no profile' : '@somaya___19'}</Text>
        </View>
      </View>
      <Animated.Text numberOfLines={2} style={{ color: ink, fontSize: 12.5, lineHeight: 17, height: 34, marginTop: 6, opacity: say }}>{post[anon ? 1 : 0].join('\n')}</Animated.Text>
      {/* On the dark side from the right: clear of the character's head */}
      <View style={{ flexDirection: anon ? 'row-reverse' : 'row', alignItems: 'center', gap: 7, marginTop: 4 }}>
        <Pressable onPress={like} hitSlop={10}>
          <Animated.View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, transform: [{ scale: pop }] }}>
            <Heart size={13} color={anon ? '#22d3a0' : '#ff4d6d'} fill={anon ? '#22d3a0' : '#ff4d6d'} />
            <Text style={{ color: anon ? '#22d3a0' : '#ff4d6d', fontSize: 11, fontWeight: '800' }}>{loves}{taps[at]! > 0 && <Text style={{ fontSize: 9.5 }}> +{taps[at]}</Text>}</Text>
          </Animated.View>
        </Pressable>
        {([[MessageCircle, comments], [Send, shares]] as const).slice(0, width < 350 ? 1 : 2).map(([Icon, n]) => (
          <View key={n} style={{ flexDirection: 'row', alignItems: 'center', gap: 2, opacity: 0.6 }}>
            <Icon size={12} color={ink} />
            <Text style={{ color: ink, fontSize: 10.5, fontWeight: '600' }}>{n}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Rays (yourself) or rings (no one), spreading from the character's face on the line. */
function Pattern({ anon, w, h, cy, color }: { anon?: boolean; w: number; h: number; cy: number; color: string }) {
  if (anon) return <Svg width={w} height={h} style={{ position: 'absolute' }}>{[5, 4, 3, 2, 1, 0].map((n) => <Circle key={n} cx={0} cy={cy} r={60 + n * 60} fill="none" stroke={color} strokeWidth={30} />)}</Svg>;
  const far = h + w;
  const point = (deg: number) => `${w - Math.sin((deg * Math.PI) / 180) * far} ${cy + Math.cos((deg * Math.PI) / 180) * far}`;
  return (
    <Svg width={w} height={h} style={{ position: 'absolute' }}>
      {Array.from({ length: 12 }, (_, n) => <Path key={n} d={`M${w} ${cy} L${point(n * 15)} L${point(n * 15 + 7.5)} Z`} fill={color} />)}
    </Svg>
  );
}

const Swash = ({ color, width }: { color: string; width: number }) => (
  <Svg width={width} height={width * 0.06} viewBox="0 0 300 18" style={{ marginTop: 1 }}><Path d="M4 12 C70 2 150 2 296 8 C210 8 150 10 96 16" fill="none" stroke={color} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" /></Svg>
);

/** The others in the dark: eyes that watch whatever is going on, but not the password. */
function Watchers({ eyes, size }: { eyes: Eyes; size: number }) {
  const k = size / 84;
  return (
    <View style={{ width: size, height: 30 * k }}>
      {[0, 46].map((x, i) => {
        const shut = eyes.shut[i]!;
        const open = Animated.multiply(eyes.blink, shut.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }));
        const box = { position: 'absolute' as const, left: x * k, top: 0, width: 38 * k, height: 30 * k };
        return (
          <View key={x} style={box}>
            <Animated.View style={{ position: 'absolute', opacity: shut }}><Svg width={38 * k} height={30 * k} viewBox="0 0 38 30"><Path d="M3 14 Q19 25 35 14" fill="none" stroke="#17614f" strokeWidth={4} strokeLinecap="round" /></Svg></Animated.View>
            <Animated.View style={{ width: 38 * k, height: 30 * k, alignItems: 'center', justifyContent: 'center', transform: [{ scaleY: open }] }}>
              <Svg width={38 * k} height={30 * k} viewBox="0 0 38 30" style={{ position: 'absolute' }}><Path d="M0 15 C7 0 31 0 38 17 C30 31 8 31 0 15Z" fill="#22d3a0" /></Svg>
              <Animated.View style={{ width: 12 * k, height: 12 * k, borderRadius: 6 * k, backgroundColor: '#04100c', transform: [{ translateX: Animated.multiply(eyes.look.x, k * 1.4) }, { translateY: Animated.multiply(eyes.look.y, k * 1.2) }] }} />
            </Animated.View>
          </View>
        );
      })}
    </View>
  );
}

/**
 * Log in / sign up, same idea as the website: the top of the screen is a poster split down the middle, "yourself" in a
 * burst of colour and "no one" in the dark, and a character on the line wears half a mask. Every eye follows your finger
 * and what you type, and they all close for the password.
 */
export function AuthStage({ children, action }: { children: ReactNode; action?: { label: string; onPress: () => void } }) {
  const { c, isDark } = useTheme();
  const { site } = useSettings();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [you, right] = splitTagline(site.tagline).map(twoLines) as [string, string];
  const size = Math.min(34, (width * 0.39) / (Math.max(5, ...`${you}\n${right}`.split('\n').map((l) => l.length)) * 0.58));
  const height = insets.top + 214 + PEEK + ROUND;
  const half = width / 2;

  const [turn, setTurn] = useState(0); // which pair of example posts
  const [bob] = useState(() => new Animated.Value(0));
  const [rise] = useState(() => new Animated.Value(1));
  const [shake] = useState(() => new Animated.Value(0));
  const [eyes] = useState<Eyes>(() => ({ look: new Animated.ValueXY({ x: 0, y: 2 }), blink: new Animated.Value(1), shut: [new Animated.Value(0), new Animated.Value(0)] }));
  const [oh, setOh] = useState(false);

  const look = useCallback((x: number, y: number) => {
    Animated.timing(eyes.look, { toValue: { x: Math.max(-1, Math.min(1, x)) * 5, y: Math.max(-1, Math.min(1, y)) * 5 }, duration: 140, useNativeDriver: native }).start();
  }, [eyes]);
  const lids = useCallback((l: number, r: number) => {
    Animated.parallel([l, r].map((v, i) => Animated.timing(eyes.shut[i]!, { toValue: v, duration: 140, useNativeDriver: native }))).start();
  }, [eyes]);

  useEffect(() => {
    let alive = true;
    let posts: ReturnType<typeof setInterval> | undefined;
    const loops: Animated.CompositeAnimation[] = [];
    const ease = (v: Animated.Value, toValue: number, duration: number, delay = 0) => Animated.timing(v, { toValue, duration, delay, easing: Easing.inOut(Easing.quad), useNativeDriver: native });
    void AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then((still) => {
      if (!alive) return;
      if (still) return rise.setValue(0);
      Animated.spring(rise, { toValue: 0, useNativeDriver: native, speed: 9, bounciness: 11 }).start();
      posts = setInterval(() => setTurn((n) => n + 1), 5000);
      loops.push(Animated.loop(Animated.sequence([ease(bob, 4, 2200), ease(bob, 0, 2200)])), Animated.loop(Animated.sequence([ease(eyes.blink, 0.08, 90, 3800), ease(eyes.blink, 1, 110)])));
      loops.forEach((l) => l.start());
    });
    return () => { alive = false; clearInterval(posts); loops.forEach((l) => l.stop()); };
  }, [bob, eyes, rise]);

  const oopsTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(oopsTimer.current), []);
  const stage = useMemo<Stage>(() => ({
    reading: (text) => { lids(0, 0); look(text.length / 9 - 1, 1); },
    secret: (shown) => {
      if (shown === null) return lids(0, 0);
      lids(1, shown ? 0 : 1);
    },
    oops: () => {
      if (native) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      setOh(true);
      clearTimeout(oopsTimer.current);
      oopsTimer.current = setTimeout(() => setOh(false), 900);
      Animated.sequence([-10, 10, -8, 8, 0].map((v) => Animated.timing(shake, { toValue: v, duration: 80, useNativeDriver: native }))).start();
    },
  }), [lids, look, shake]);

  // Touch or drag: everyone looks at the finger
  const touch = (e: GestureResponderEvent) => {
    const nx = (e.nativeEvent.pageX - width / 2) / (width / 2);
    look(nx * 1.4, (e.nativeEvent.pageY - height + 100) / 120);
  };

  const face = {
    position: 'absolute' as const, top: height - ROUND - PEEK, left: (width - FACE) / 2, width: FACE, height: FACE,
    transform: [{ translateX: shake }, { translateY: Animated.add(bob, rise.interpolate({ inputRange: [0, 1], outputRange: [0, PEEK] })) }],
  };
  const phrase = { fontSize: size, lineHeight: size * 1.05, fontWeight: '800' as const, letterSpacing: -size * 0.035 };
  const side = { position: 'absolute' as const, top: 0, width: half, height, overflow: 'hidden' as const };
  const column = { paddingTop: insets.top + 62 };
  // Both halves turn around the same point, in the middle of the screen
  const cardBox = { width: half - 10 + UNDER, marginTop: 13, transform: [{ translateY: Animated.multiply(bob, -1) }, { rotate: '-1.5deg' }] };
  const faceY = height - ROUND - PEEK + FACE / 2;

  return (
    <StageContext.Provider value={stage}>
      <StatusBar style="light" />
      <View style={{ flex: 1, backgroundColor: c.card }}>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" bounces={false} overScrollMode="never">
            <View onStartShouldSetResponder={() => true} onResponderGrant={touch} onResponderMove={touch} style={{ height, overflow: 'hidden' }}>
              <View style={[side, { left: 0, backgroundColor: c.primary }]}>
                <Pattern w={half} h={height} cy={faceY} color="rgba(255,255,255,0.12)" />
                <View style={[column, { paddingLeft: 18 }]}>
                  <View style={{ alignSelf: 'flex-start' }}><Text style={[phrase, { color: '#fff' }]}>{you}</Text><Swash color="#ffc53d" width={size * 3.9} /></View>
                  <Animated.View style={[cardBox, { marginLeft: -8, transformOrigin: [half - 10, '50%', 0] }]} importantForAccessibility="no-hide-descendants"><Sample turn={turn} /></Animated.View>
                </View>
                <Animated.View style={{ position: 'absolute', left: half * 0.12, bottom: ROUND + 34, transform: [{ translateY: Animated.multiply(bob, 2) }, { rotate: '12deg' }] }}>
                  <Svg width={22} height={22} viewBox="0 0 40 40"><Path d="M20 0 L25 14 L40 15 L28 24 L32 39 L20 30 L8 39 L12 24 L0 15 L15 14Z" fill="#ffc53d" /></Svg>
                </Animated.View>
                <Animated.View style={{ position: 'absolute', left: half * 0.36, bottom: ROUND + 22, transform: [{ translateY: Animated.multiply(bob, -2) }] }}>
                  <View style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 4, borderColor: '#ff8f6b' }} />
                </Animated.View>
              </View>
              <View style={[side, { right: 0, backgroundColor: isDark ? '#030907' : '#06120e' }]}>
                <Pattern anon w={half} h={height} cy={faceY} color={isDark ? '#07160f' : '#0a1e17'} />
                <View style={[column, { paddingRight: 18, alignItems: 'flex-end' }]}>
                  <View style={{ alignItems: 'flex-end' }}><Text style={[phrase, { color: '#eafff7', textAlign: 'right' }]}>{right}</Text><Swash color="#22d3a0" width={size * 3.5} /></View>
                  <Animated.View style={[cardBox, { marginRight: -8, transformOrigin: [UNDER, '50%', 0] }]} importantForAccessibility="no-hide-descendants"><Sample anon turn={turn} /></Animated.View>
                </View>
                <View style={{ position: 'absolute', left: half * 0.5, bottom: ROUND + 42 }}><Watchers eyes={eyes} size={36} /></View>
                <View style={{ position: 'absolute', left: half * 0.76, bottom: ROUND + 20 }}><Watchers eyes={eyes} size={27} /></View>
              </View>
              {/* Two halves of one head, cut where the sides meet */}
              <View pointerEvents="none" style={[side, { left: 0 }]}><Animated.View style={face}><BareFace oh={oh} /><EyePair eyes={eyes} /></Animated.View></View>
              <View pointerEvents="none" style={[side, { right: 0 }]}><Animated.View style={[face, { left: -FACE / 2 }]}><MaskedFace /><EyePair eyes={eyes} masked /></Animated.View></View>
              <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 8, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                {/* The name's gradient needs a dark ground */}
                <View pointerEvents="none" style={{ flexDirection: 'row', alignItems: 'center', gap: 9, marginLeft: -6, borderRadius: 16, paddingVertical: 4, paddingLeft: 6, paddingRight: 13, backgroundColor: '#111118' }}>
                  <Image source={require('../../assets/logo.png')} style={{ width: 36, height: 36 }} />
                  <BrandName name={site.name} color="#fff" style={{ fontSize: 20, fontWeight: '800', letterSpacing: -0.4 }} />
                </View>
                {action && (
                  <Pressable onPress={action.onPress} hitSlop={6} accessibilityRole="button" style={({ pressed }) => ({ height: 40, justifyContent: 'center', borderRadius: 999, paddingHorizontal: 16, backgroundColor: '#fff', opacity: pressed ? 0.8 : 1 })}>
                    <Text style={{ color: '#17133a', fontWeight: '700', fontSize: 14 }}>{action.label}</Text>
                  </Pressable>
                )}
              </View>
            </View>
            <View style={{ flexGrow: 1, marginTop: -ROUND, borderTopLeftRadius: ROUND, borderTopRightRadius: ROUND, backgroundColor: c.card, paddingHorizontal: 20, paddingTop: 30, paddingBottom: Math.max(insets.bottom, 12) + 16 }}>
              <Hand side="left" color="#ffc53d" shade="#f0a51f" />
              <Hand side="right" color="#17614f" shade="#0f463a" />
              {children}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </StageContext.Provider>
  );
}
