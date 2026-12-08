/**
 * Xin quẻ: one fortune a day at the incense altar in front of the pavilion. Light-hearted,
 * work-friendly sayings. Which one you get is decided by the server from your id and the
 * day, so drawing again the same day gives the same stick.
 */

export type FortuneLevel = 'great' | 'good' | 'fair';

export interface Fortune {
  level: FortuneLevel;
  vi: string;
  en: string;
}

export const FORTUNES: readonly Fortune[] = [
  {
    level: 'great',
    vi: 'Gió thuận buồm xuôi. Việc khó hôm nay sẽ gỡ được nút thắt.',
    en: 'Fair winds. Today the knotty task comes loose.',
  },
  {
    level: 'great',
    vi: 'Hoa nở đúng mùa. Ý tưởng ấp ủ đã đến lúc chia sẻ.',
    en: 'Flowers bloom in season. Time to share that idea you have been keeping.',
  },
  {
    level: 'great',
    vi: 'Trăng tròn soi lối. Cuộc họp hôm nay ngắn gọn và có kết luận.',
    en: "A full moon lights the way. Today's meeting is short and decides something.",
  },
  {
    level: 'great',
    vi: 'Cá chép hoá rồng. Một bước tiến lớn đang chờ bạn.',
    en: 'The carp becomes a dragon. A big step forward awaits.',
  },
  {
    level: 'great',
    vi: 'Nước chảy đá mòn. Sự kiên trì của bạn sắp được đền đáp.',
    en: 'Water wears down stone. Your patience is about to pay off.',
  },
  {
    level: 'great',
    vi: 'Một cây làm chẳng nên non. Hôm nay hợp tác sẽ ra quả ngọt.',
    en: 'One tree is not a forest. Teamwork bears sweet fruit today.',
  },
  {
    level: 'great',
    vi: 'Mây tan trời sáng. Lỗi khó bắt sẽ tự lộ diện.',
    en: 'Clouds part. The elusive bug will show itself.',
  },
  {
    level: 'great',
    vi: 'Thuận buồm xuôi gió, code chạy ngay lần đầu.',
    en: 'Smooth sailing: the code runs first time.',
  },
  {
    level: 'good',
    vi: 'Chậm mà chắc. Làm từng việc nhỏ, cuối ngày sẽ thấy nhiều.',
    en: 'Slow and steady. Small steps add up by evening.',
  },
  {
    level: 'good',
    vi: 'Uống trà trước, quyết sau. Một khoảng lặng giúp bạn sáng suốt.',
    en: 'Tea first, decisions after. A pause brings clarity.',
  },
  {
    level: 'good',
    vi: 'Hỏi một câu, đỡ lạc ba ngày. Đừng ngại nhờ đồng nghiệp.',
    en: 'One question saves three days lost. Ask a colleague.',
  },
  {
    level: 'good',
    vi: 'Lá rụng về cội. Xem lại việc cũ, có điều đáng học.',
    en: 'Leaves return to the roots. Look back at old work: there is a lesson.',
  },
  {
    level: 'good',
    vi: 'Gieo hạt hôm nay, gặt mùa sau. Viết tài liệu cho người đến sau.',
    en: 'Sow today, reap next season. Write the docs for whoever comes next.',
  },
  {
    level: 'good',
    vi: 'Có công mài sắt, có ngày nên kim. Tiếp tục nhé.',
    en: 'Grind the iron long enough and it becomes a needle. Keep going.',
  },
  {
    level: 'good',
    vi: 'Một nụ cười bằng mười thang thuốc. Khen ai đó một câu hôm nay.',
    en: 'A smile is worth ten medicines. Compliment someone today.',
  },
  {
    level: 'good',
    vi: 'Đường xa mới biết ngựa hay. Việc dài hơi đang đi đúng hướng.',
    en: 'A long road shows a good horse. The long project is on track.',
  },
  {
    level: 'good',
    vi: 'Nghỉ đúng lúc là để đi xa hơn. Đứng dậy vươn vai đi.',
    en: 'Resting well is how you go further. Get up and stretch.',
  },
  {
    level: 'fair',
    vi: 'Trời sắp mưa, nhớ mang ô. Kiểm tra kỹ trước khi gửi.',
    en: 'Rain is coming, bring an umbrella. Double-check before you send.',
  },
  {
    level: 'fair',
    vi: 'Nước đổ lá khoai. Có việc không theo ý, cứ bình tĩnh.',
    en: 'Water off a taro leaf. Some things will not stick; stay calm.',
  },
  {
    level: 'fair',
    vi: 'Sóng gió rồi sẽ qua. Ưu tiên một việc thôi hôm nay.',
    en: 'The storm will pass. Pick just one priority today.',
  },
  {
    level: 'fair',
    vi: 'Đi một ngày đàng, học một sàng khôn. Sai cũng là bài học.',
    en: 'Every journey teaches something. Mistakes are lessons too.',
  },
  {
    level: 'fair',
    vi: 'Ăn có nhai, nói có nghĩ. Đọc lại tin nhắn trước khi gửi.',
    en: 'Chew before you swallow, think before you speak. Re-read that message.',
  },
  {
    level: 'fair',
    vi: 'Tắt đèn nhà ngói cũng như nhà tranh. Hôm nay nên về sớm.',
    en: 'In the dark all houses look alike. Log off on time today.',
  },
  {
    level: 'fair',
    vi: 'Cẩn tắc vô áy náy. Sao lưu trước khi thay đổi lớn.',
    en: 'Better safe than sorry. Back up before big changes.',
  },
];

/** The day as YYYY-MM-DD in `timeZone` (falls back to Vietnam time). */
export function dayKey(at: Date, timeZone: string | null): string {
  const format = (tz: string) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(at);
  try {
    return format(timeZone ?? 'Asia/Ho_Chi_Minh');
  } catch {
    return format('Asia/Ho_Chi_Minh');
  }
}

/** Today's fortune for this person (the same all day). */
export function fortuneFor(userId: string, day: string): number {
  let h = 2166136261;
  for (const c of `${userId}:${day}`) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % FORTUNES.length;
}

/** A valid IANA time zone name, or null. */
export function cleanTimeZone(tz: string | undefined | null): string | null {
  if (!tz || tz.length > 64) return null;
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return tz;
  } catch {
    return null;
  }
}
