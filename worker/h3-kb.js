/**
 * H3 Cinematography Knowledge Base (RAG Edge Module for open-creative-lab BFF).
 * Enriches vague natural-language web prompts with dataset-verified cinematography defaults
 * before forwarding to Model B v6.1 Vision DiT.
 */

export const H3_CINEMATOGRAPHY_KB = {
  version: 'h3-kb-v1.0',
  dataset_priors: {
    source_sequences: 51,
    frames_24fps: 175800,
    front_hemisphere_target_pct: '70-85%',
    head_gate_target_pct: '>=96%',
  },
  style_presets: [
    {
      id: 'kpop_stage',
      keywords: ['韩流', '打歌', '女团', '男团', '舞台', 'kpop', 'k-pop', 'idol'],
      dit_autonomy: 0.72,
      max_shot_sec: 4.8,
      bpm: 128,
      prompt_hint: '快歌节奏切镜，正面主导全景与中景交替，副歌缓慢推近抓眼神',
    },
    {
      id: 'lyrical_ballad',
      keywords: ['抒情', '慢歌', '独舞', '温柔', '古典', '古风', 'ballad', 'lyrical', 'slow'],
      dit_autonomy: 0.65,
      max_shot_sec: 7.5,
      bpm: 82,
      prompt_hint: '慢歌平稳长镜头，缓慢推近中景与柔和环绕，严禁剧烈上下颠簸',
    },
    {
      id: 'hiphop_hype',
      keywords: ['街舞', '高燃', '炸场', '说唱', '电音', 'hiphop', 'hip-hop', 'hype', 'fast'],
      dit_autonomy: 0.80,
      max_shot_sec: 4.2,
      bpm: 136,
      prompt_hint: '快歌高燃多切点，低角度广角全景与动感环绕交替',
    },
    {
      id: 'tight_indoor',
      keywords: ['室内', '狭小', '房间', '教室', '练习室', 'indoor', 'room', 'studio'],
      dit_autonomy: 0.60,
      max_shot_sec: 6.0,
      bpm: 116,
      prompt_hint: '室内安全机距中近景，避免后退穿墙与过高俯拍',
    },
  ],
};

export function matchH3StylePreset(promptText) {
  const lower = String(promptText || '').toLowerCase();
  for (const preset of H3_CINEMATOGRAPHY_KB.style_presets) {
    if (preset.keywords.some((kw) => lower.includes(kw.toLowerCase()))) {
      return preset;
    }
  }
  return null;
}
