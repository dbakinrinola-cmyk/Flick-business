import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthedRequest } from './auth.ts';

const router = Router();

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const captionSchema = z.object({
  topic: z.string().min(2).max(400),
  category: z.string().min(2).max(60),
  tone: z.enum(['inspiring', 'concise', 'storytelling', 'technical']).default('inspiring'),
  role: z.string().max(120).optional(),
});

router.post('/caption', requireAuth, async (req: AuthedRequest, res) => {
  const parsed = captionSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid caption request', details: parsed.error.flatten() });
  }

  try {
    const ai = getGeminiClient();
    const { topic, category, tone, role } = parsed.data;
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Generate 3 creator-first short-video caption options and 6 relevant professional hashtags for Flick (a professional short-video social network).
Topic/Description: ${topic}
Category: ${category}
Creator Role: ${role || 'Creator & Professional'}
Tone: ${tone}
Keep each caption punchy, authentic, and under 220 characters.`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            captions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Three distinct short-video caption options.',
            },
            hashtags: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Six concise hashtags without spaces (include # prefix).',
            },
            hookTitle: {
              type: Type.STRING,
              description: 'One short title under 70 characters.',
            },
          },
          required: ['captions', 'hashtags', 'hookTitle'],
        },
      },
    });

    const data = JSON.parse((response.text ?? '{}').trim());
    return res.json(data);
  } catch (err) {
    console.error('Gemini caption generation error:', err);
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to generate AI caption suggestions',
    });
  }
});

const networkingSchema = z.object({
  action: z.enum([
    'recommend_people',
    'draft_intro',
    'improve_headline',
    'summarize_profile',
    'recommend_opportunities',
  ]),
  userProfile: z.object({
    displayName: z.string().max(80),
    headline: z.string().max(160).optional(),
    industry: z.string().max(80).optional(),
    skills: z.array(z.string().max(50)).max(20).optional(),
    networkingGoals: z.array(z.string().max(60)).max(10).optional(),
  }),
  targetProfile: z
    .object({
      uid: z.string().max(128).optional(),
      displayName: z.string().max(80),
      headline: z.string().max(160).optional(),
      bio: z.string().max(800).optional(),
      industry: z.string().max(80).optional(),
      skills: z.array(z.string().max(50)).max(20).optional(),
      networkingGoals: z.array(z.string().max(60)).max(10).optional(),
    })
    .optional(),
  candidates: z
    .array(
      z.object({
        uid: z.string().max(128),
        displayName: z.string().max(80),
        headline: z.string().max(160).optional(),
        industry: z.string().max(80).optional(),
        skills: z.array(z.string().max(50)).max(20).optional(),
        networkingGoals: z.array(z.string().max(60)).max(10).optional(),
      })
    )
    .max(25)
    .optional(),
  opportunities: z
    .array(
      z.object({
        id: z.string().max(128),
        title: z.string().max(140),
        company: z.string().max(100),
        type: z.string().max(40),
        skills: z.array(z.string().max(50)).max(12).optional(),
      })
    )
    .max(25)
    .optional(),
  customPrompt: z.string().max(400).optional(),
});

router.post('/networking', requireAuth, async (req: AuthedRequest, res) => {
  const parsed = networkingSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid assistant request', details: parsed.error.flatten() });
  }

  try {
    const ai = getGeminiClient();
    const { action, userProfile, targetProfile, candidates, opportunities, customPrompt } = parsed.data;

    let prompt = '';
    if (action === 'recommend_people') {
      prompt = `You are Flick's AI Networking Assistant. Help this creator build meaningful professional connections. Never claim to send anything automatically.
Current user: ${JSON.stringify(userProfile)}
Candidate creators: ${JSON.stringify(candidates || [])}
Additional context: ${customPrompt || 'Find high-signal collaborators, mentors, or co-founders.'}
Recommend up to 4 people from the candidate list, explaining why each is a strong match and suggesting a specific conversation starter.`;
    } else if (action === 'draft_intro') {
      prompt = `You are Flick's AI Networking Assistant. Draft 2 thoughtful, concise "Why connect?" messages (under 240 chars each) that the user can review and edit before sending.
Sender: ${JSON.stringify(userProfile)}
Recipient: ${JSON.stringify(targetProfile || {})}
Extra context: ${customPrompt || 'Interested in connecting around shared work.'}`;
    } else if (action === 'improve_headline') {
      prompt = `You are Flick's AI Networking Assistant. Suggest 3 stronger, clearer professional headlines for this creator on Flick (each under 110 characters, crisp and authentic, no buzzword fluff).
Profile: ${JSON.stringify(userProfile)}
Focus: ${customPrompt || 'Highlight craft, impact, and collaboration openness.'}`;
    } else if (action === 'summarize_profile') {
      prompt = `You are Flick's AI Networking Assistant. Summarize this creator's profile in 3 concise highlights and suggest 2 ways someone could collaborate with them.
Profile: ${JSON.stringify(targetProfile || userProfile)}`;
    } else {
      prompt = `You are Flick's AI Networking Assistant. Recommend the top 3 matching opportunities from the list below for this user and explain why.
User: ${JSON.stringify(userProfile)}
Opportunities: ${JSON.stringify(opportunities || [])}
Focus: ${customPrompt || 'Best career and collaboration fit.'}`;
    }

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          'Be warm, crisp, specific, and practical. Never invent candidate IDs that were not provided. Never imply an action was sent automatically—always remind the user they are in control.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: {
              type: Type.STRING,
              description: 'Concise 1-2 sentence overview.',
            },
            suggestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING, description: 'Optional referenced user/opportunity ID if applicable.' },
                  title: { type: Type.STRING, description: 'Option title, person name, or highlight.' },
                  detail: { type: Type.STRING, description: 'Specific reason, headline, or draft text.' },
                  draftMessage: { type: Type.STRING, description: 'Ready-to-edit outreach note if applicable.' },
                },
                required: ['title', 'detail'],
              },
            },
          },
          required: ['summary', 'suggestions'],
        },
      },
    });

    const data = JSON.parse((response.text ?? '{}').trim());
    return res.json(data);
  } catch (err) {
    console.error('Gemini networking assistant error:', err);
    return res.status(502).json({
      error: err instanceof Error ? err.message : 'AI Networking Assistant request failed',
    });
  }
});

export default router;
