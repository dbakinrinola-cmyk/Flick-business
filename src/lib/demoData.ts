import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import type {
  CommunityItem,
  OpportunityItem,
  Profile,
  ProjectItem,
  VideoPost,
} from '../types/flick';
import { db, handleFirestoreError, OperationType } from './firebase';

export const DEMO_PROFILES: Profile[] = [
  {
    uid: 'demo_creator_lin',
    displayName: 'Maya Lin',
    handle: 'mayalin.ai',
    headline: 'Spatial Computing Engineer · Building WebGPU neural visualizers',
    bio: 'Crafting real-time 3D developer tools and open-source spatial interfaces. Always excited to jam with creative engineers and early-stage founders.',
    location: 'San Francisco, CA',
    industry: 'Artificial Intelligence',
    photoUrl: '/src/assets/images/avatar_creator_lead_1796469321138.jpg',
    coverUrl: '/src/assets/images/profile_cover_futuristic_1796469321353.jpg',
    skills: ['WebGPU', 'TypeScript', 'Three.js', 'PyTorch', 'Systems Design'],
    networkingGoals: ['Find a co-founder', 'Collaborate on projects', 'Build a professional community'],
    experience: [
      {
        role: 'Lead Spatial Systems Engineer',
        company: 'Lumina Compute',
        period: '2024 – Present',
        summary: 'Architected browser-native 3D telemetry engines used by 14,000+ ML researchers.',
      },
      {
        role: 'Graphics Engineer',
        company: 'Northstar Studio',
        period: '2021 – 2024',
      },
    ],
    education: [{ school: 'UC Berkeley', degree: 'B.S. EECS', period: '2017 – 2021' }],
    certifications: ['CUDA Accelerated Computing', 'WebGPU Working Group Contributor'],
    followersCount: 1840,
    followingCount: 215,
    connectionsCount: 342,
    verified: true,
    isDemo: true,
    status: 'active',
  },
  {
    uid: 'demo_creator_chen',
    displayName: 'Sora Takahashi',
    handle: 'sora.industrial',
    headline: 'Industrial & Spatial UX Designer · Glassware & Tactile Interfaces',
    bio: 'Exploring the bridge between physical hardware ergonomics and calm software interfaces. Sharing weekly studio teardown reels.',
    location: 'Tokyo / London',
    industry: 'Product Design',
    photoUrl: '/src/assets/images/creator_design_studio_1796469322761.jpg',
    coverUrl: '/src/assets/images/profile_cover_futuristic_1796469321353.jpg',
    skills: ['Figma', 'Industrial Design', 'Prototyping', 'Design Systems', 'CAD'],
    networkingGoals: ['Find clients', 'Collaborate on projects', 'Find a mentor'],
    experience: [
      {
        role: 'Principal Hardware UX Designer',
        company: 'Koto Atelier',
        period: '2023 – Present',
      },
    ],
    education: [{ school: 'Royal College of Art', degree: 'M.A. Design Products', period: '2020 – 2022' }],
    certifications: ['Red Dot Luminary Finalist'],
    followersCount: 920,
    followingCount: 180,
    connectionsCount: 194,
    verified: true,
    isDemo: true,
    status: 'active',
  },
  {
    uid: 'demo_creator_nair',
    displayName: 'Ananya Nair',
    handle: 'ananya.climatetech',
    headline: 'Founder @ Verda Grid · Hardware Telemetry for Microgrids',
    bio: 'Turning edge power electronics into resilient community energy networks. Sharing our lab-to-field milestones openly on Flick.',
    location: 'Berlin, Germany',
    industry: 'Climate Technology',
    photoUrl: '/src/assets/images/creator_founder_pitch_1796469321335.jpg',
    coverUrl: '/src/assets/images/profile_cover_futuristic_1796469321353.jpg',
    skills: ['Embedded C++', 'Power Electronics', 'Hardware GTM', 'Fundraising'],
    networkingGoals: ['Hire professionals', 'Find business partners', 'Find a mentor'],
    experience: [
      {
        role: 'Co-Founder & CEO',
        company: 'Verda Grid',
        period: '2023 – Present',
      },
    ],
    education: [{ school: 'ETH Zurich', degree: 'M.Sc. Energy Science', period: '2019 – 2021' }],
    certifications: ['EU CleanTech Fellow'],
    followersCount: 1410,
    followingCount: 140,
    connectionsCount: 278,
    verified: true,
    isDemo: true,
    status: 'active',
  },
  {
    uid: 'demo_creator_moreau',
    displayName: 'Julian Moreau',
    handle: 'jmoreau.sound',
    headline: 'Audio Systems Architect & Modular Sound Designer',
    bio: 'Designing spatial audio engines for interactive apps, film, and hardware synthesizers. Every patch tells a technical story.',
    location: 'Montreal, QC',
    industry: 'Audio & Music Tech',
    photoUrl: '/src/assets/images/creator_music_synth_1796469321392.jpg',
    coverUrl: '/src/assets/images/profile_cover_futuristic_1796469321353.jpg',
    skills: ['DSP', 'WebAudio', 'Modular Synthesis', 'Rust', 'Spatial Audio'],
    networkingGoals: ['Find clients', 'Collaborate on projects', 'Build a professional community'],
    experience: [
      {
        role: 'Audio Director',
        company: 'Resonance Labs',
        period: '2022 – Present',
      },
    ],
    education: [{ school: 'McGill University', degree: 'B.Mus Sound Recording', period: '2016 – 2020' }],
    certifications: ['AES Spatial Audio Member'],
    followersCount: 645,
    followingCount: 312,
    connectionsCount: 129,
    verified: false,
    isDemo: true,
    status: 'active',
  },
];

export const DEMO_VIDEOS: VideoPost[] = [
  {
    id: 'demo_vid_1',
    authorId: 'demo_creator_lin',
    authorName: 'Maya Lin',
    authorHandle: 'mayalin.ai',
    authorHeadline: 'Spatial Computing Engineer',
    authorPhotoUrl: '/src/assets/images/avatar_creator_lead_1796469321138.jpg',
    authorVerified: true,
    title: '60-second breakdown: rendering 1M neural nodes in WebGPU',
    caption: 'We cut frame times from 34ms down to 4.2ms using compute shaders and instanced geometry. Watch how the pipeline maps live inference telemetry directly in the browser.',
    hashtags: ['#WebGPU', '#SpatialAI', '#BuildInPublic', '#GraphicsEng'],
    category: 'Technology',
    mediaUrl: '/src/assets/images/creator_ai_demo_1796469321292.jpg',
    mediaType: 'showcase',
    thumbnailUrl: '/src/assets/images/creator_ai_demo_1796469321292.jpg',
    location: 'San Francisco, CA',
    projectLink: 'https://github.com/flick-showcase/webgpu-neural-viz',
    likesCount: 412,
    commentsCount: 38,
    savesCount: 164,
    sharesCount: 49,
    pinned: true,
    isDemo: true,
    status: 'published',
  },
  {
    id: 'demo_vid_2',
    authorId: 'demo_creator_chen',
    authorName: 'Sora Takahashi',
    authorHandle: 'sora.industrial',
    authorHeadline: 'Industrial & Spatial UX Designer',
    authorPhotoUrl: '/src/assets/images/creator_design_studio_1796469322761.jpg',
    authorVerified: true,
    title: 'Sketching tactile glass UI before writing a single line of CSS',
    caption: 'Why we still start hardware-adjacent software concepts on frosted acrylic and pen. Tactile rhythm always reveals hierarchy flaws early.',
    hashtags: ['#ProductDesign', '#HardwareUX', '#DesignProcess', '#StudioLog'],
    category: 'Design',
    mediaUrl: '/src/assets/images/creator_design_studio_1796469322761.jpg',
    mediaType: 'showcase',
    thumbnailUrl: '/src/assets/images/creator_design_studio_1796469322761.jpg',
    location: 'London, UK',
    projectLink: 'https://koto-atelier.example.com/glass-ui',
    likesCount: 289,
    commentsCount: 24,
    savesCount: 132,
    sharesCount: 31,
    pinned: true,
    isDemo: true,
    status: 'published',
  },
  {
    id: 'demo_vid_3',
    authorId: 'demo_creator_nair',
    authorName: 'Ananya Nair',
    authorHandle: 'ananya.climatetech',
    authorHeadline: 'Founder @ Verda Grid',
    authorPhotoUrl: '/src/assets/images/creator_founder_pitch_1796469321335.jpg',
    authorVerified: true,
    title: 'Inside our Rev 1.2 microgrid controller thermal stress test',
    caption: 'Hardware startups rarely show the messy middle. Here is how our milled aluminum enclosure solved a 14°C hotspot before pilot deployment.',
    hashtags: ['#ClimateTech', '#HardwareStartup', '#FounderJourney', '#CleanEnergy'],
    category: 'Entrepreneurship',
    mediaUrl: '/src/assets/images/creator_founder_pitch_1796469321335.jpg',
    mediaType: 'showcase',
    thumbnailUrl: '/src/assets/images/creator_founder_pitch_1796469321335.jpg',
    location: 'Berlin, Germany',
    projectLink: 'https://verda-grid.example.com/rev1-2',
    likesCount: 534,
    commentsCount: 52,
    savesCount: 198,
    sharesCount: 74,
    pinned: true,
    isDemo: true,
    status: 'published',
  },
  {
    id: 'demo_vid_4',
    authorId: 'demo_creator_moreau',
    authorName: 'Julian Moreau',
    authorHandle: 'jmoreau.sound',
    authorHeadline: 'Audio Systems Architect',
    authorPhotoUrl: '/src/assets/images/creator_music_synth_1796469321392.jpg',
    authorVerified: false,
    title: 'Patching procedural UI haptics from analog Eurorack transients',
    caption: 'Every product interaction has an acoustic signature. Sampling voltage-controlled envelopes to design subtle, non-fatiguing app feedback.',
    hashtags: ['#SoundDesign', '#AudioTech', '#ModularSynth', '#ProductCraft'],
    category: 'Music',
    mediaUrl: '/src/assets/images/creator_music_synth_1796469321392.jpg',
    mediaType: 'showcase',
    thumbnailUrl: '/src/assets/images/creator_music_synth_1796469321392.jpg',
    location: 'Montreal, QC',
    likesCount: 178,
    commentsCount: 19,
    savesCount: 86,
    sharesCount: 22,
    pinned: false,
    isDemo: true,
    status: 'published',
  },
];

export const DEMO_PROJECTS: ProjectItem[] = [
  {
    id: 'demo_proj_1',
    ownerId: 'demo_creator_lin',
    ownerName: 'Maya Lin',
    title: 'NeuralMesh WebGPU Inspector',
    summary: 'Real-time 3D compute-graph profiler built for browser-side machine learning pipelines with sub-5ms frame budgets.',
    category: 'Developer Tools',
    techStack: ['WebGPU', 'TypeScript', 'WGSL', 'React'],
    liveUrl: 'https://neuralmesh.example.com',
    coverUrl: '/src/assets/images/creator_ai_demo_1796469321292.jpg',
    featured: true,
    status: 'active',
    isDemo: true,
  },
  {
    id: 'demo_proj_2',
    ownerId: 'demo_creator_nair',
    ownerName: 'Ananya Nair',
    title: 'Verda Edge Telemetry Core',
    summary: 'Ruggedized microgrid telemetry module balancing solar storage across 40+ rural health clinics.',
    category: 'Climate Hardware',
    techStack: ['Rust', 'Embedded C++', 'MQTT', 'TimeScale'],
    liveUrl: 'https://verda-grid.example.com',
    coverUrl: '/src/assets/images/creator_founder_pitch_1796469321335.jpg',
    featured: true,
    status: 'active',
    isDemo: true,
  },
  {
    id: 'demo_proj_3',
    ownerId: 'demo_creator_chen',
    ownerName: 'Sora Takahashi',
    title: 'Tactile Glass Design Language',
    summary: 'Open-source token system and physical prototyping kit for spatial computing wearables.',
    category: 'Design Systems',
    techStack: ['Figma', 'Tailwind CSS', 'Three.js', 'CAD'],
    coverUrl: '/src/assets/images/creator_design_studio_1796469322761.jpg',
    featured: true,
    status: 'active',
    isDemo: true,
  },
];

export const DEMO_OPPORTUNITIES: OpportunityItem[] = [
  {
    id: 'demo_opp_1',
    creatorId: 'demo_creator_nair',
    creatorName: 'Ananya Nair',
    creatorPhotoUrl: '/src/assets/images/creator_founder_pitch_1796469321335.jpg',
    company: 'Verda Grid',
    title: 'Founding Firmware & Telemetry Engineer',
    description: 'Join our 6-person Berlin hardware studio to own low-power telemetry firmware and over-the-air diagnostics for solar microgrids.',
    type: 'job',
    industry: 'Climate Technology',
    location: 'Berlin / Hybrid',
    compensation: '€85k – €110k + 1.2% equity',
    skills: ['Rust', 'Embedded C++', 'MQTT', 'Linux'],
    status: 'open',
    isDemo: true,
  },
  {
    id: 'demo_opp_2',
    creatorId: 'demo_creator_lin',
    creatorName: 'Maya Lin',
    creatorPhotoUrl: '/src/assets/images/avatar_creator_lead_1796469321138.jpg',
    company: 'Lumina Compute',
    title: 'Technical Co-Founder / Shader Architect',
    description: 'Looking for a graphics or compiler obsessed partner to spin out our WebGPU observability engine into a standalone developer platform.',
    type: 'cofounder',
    industry: 'Artificial Intelligence',
    location: 'Remote / San Francisco',
    compensation: 'Equal equity split + pre-seed backed',
    skills: ['WebGPU', 'WGSL', 'TypeScript', 'Compilers'],
    status: 'open',
    isDemo: true,
  },
  {
    id: 'demo_opp_3',
    creatorId: 'demo_creator_chen',
    creatorName: 'Sora Takahashi',
    creatorPhotoUrl: '/src/assets/images/creator_design_studio_1796469322761.jpg',
    company: 'Koto Atelier',
    title: 'Spatial UI Prototyping Sprint (6-Week Contract)',
    description: 'Collaborate on interactive hardware-paired prototypes for a next-generation studio instrument.',
    type: 'freelance',
    industry: 'Product Design',
    location: 'Remote (Global)',
    compensation: '$6,500 fixed sprint',
    skills: ['Figma', 'React', 'Motion', 'WebAudio'],
    status: 'open',
    isDemo: true,
  },
  {
    id: 'demo_opp_4',
    creatorId: 'demo_creator_moreau',
    creatorName: 'Julian Moreau',
    creatorPhotoUrl: '/src/assets/images/creator_music_synth_1796469321392.jpg',
    company: 'Resonance Labs',
    title: '1:1 Audio DSP & Creative Coding Mentorship',
    description: 'Bi-weekly mentorship cohort for emerging engineers and musicians building WebAudio tools or hardware synths.',
    type: 'mentorship',
    industry: 'Audio & Music Tech',
    location: 'Online Cohort',
    compensation: 'Open community fellowship',
    skills: ['WebAudio', 'DSP', 'TypeScript'],
    status: 'open',
    isDemo: true,
  },
];

export const DEMO_COMMUNITIES: CommunityItem[] = [
  {
    id: 'demo_comm_1',
    creatorId: 'demo_creator_lin',
    name: 'Spatial & WebGPU Builders',
    industry: 'Technology',
    description: 'Weekly shader teardowns, browser GPU benchmarks, and collaborative open-source sprints.',
    memberCount: 412,
    status: 'active',
    isDemo: true,
  },
  {
    id: 'demo_comm_2',
    creatorId: 'demo_creator_nair',
    name: 'Climate Hardware Founders',
    industry: 'Entrepreneurship',
    description: 'Candid supply-chain notes, pilot funding intros, and hardware lab diagnostics.',
    memberCount: 286,
    status: 'active',
    isDemo: true,
  },
  {
    id: 'demo_comm_3',
    creatorId: 'demo_creator_chen',
    name: 'Tactile Design & Audio Craft',
    industry: 'Design',
    description: 'Where industrial designers, UI engineers, and sound architects critique work in progress.',
    memberCount: 194,
    status: 'active',
    isDemo: true,
  },
];

export async function seedDemoContentToFirestore(): Promise<number> {
  let count = 0;
  for (const profile of DEMO_PROFILES) {
    try {
      await setDoc(doc(db, 'profiles', profile.uid), {
        ...profile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count++;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `profiles/${profile.uid}`);
    }
  }

  for (const video of DEMO_VIDEOS) {
    try {
      await setDoc(doc(db, 'videos', video.id), {
        ...video,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count++;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `videos/${video.id}`);
    }
  }

  for (const project of DEMO_PROJECTS) {
    try {
      await setDoc(doc(db, 'projects', project.id), {
        ...project,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count++;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `projects/${project.id}`);
    }
  }

  for (const opp of DEMO_OPPORTUNITIES) {
    try {
      await setDoc(doc(db, 'opportunities', opp.id), {
        ...opp,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      count++;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `opportunities/${opp.id}`);
    }
  }

  for (const comm of DEMO_COMMUNITIES) {
    try {
      await setDoc(doc(db, 'communities', comm.id), {
        ...comm,
        createdAt: serverTimestamp(),
      });
      count++;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `communities/${comm.id}`);
    }
  }

  return count;
}
