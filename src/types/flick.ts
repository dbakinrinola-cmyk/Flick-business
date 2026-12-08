export const VIDEO_CATEGORIES = [
  'Technology',
  'Business',
  'Entrepreneurship',
  'Education',
  'Design',
  'Music',
  'Career',
  'Innovation',
  'Lifestyle',
  'Professional Development',
] as const;

export type VideoCategory = (typeof VIDEO_CATEGORIES)[number];

export const NETWORKING_GOALS = [
  'Find clients',
  'Find employment',
  'Hire professionals',
  'Find a mentor',
  'Find a co-founder',
  'Find business partners',
  'Collaborate on projects',
  'Build a professional community',
] as const;

export type NetworkingGoal = (typeof NETWORKING_GOALS)[number];

export const OPPORTUNITY_TYPES = [
  'job',
  'freelance',
  'internship',
  'collaboration',
  'mentorship',
  'cofounder',
  'partnership',
] as const;

export type OpportunityType = (typeof OPPORTUNITY_TYPES)[number];

export type AccountType = 'Creator' | 'Professional' | 'Business' | 'Student';

export const ACCOUNT_TYPES: AccountType[] = [
  'Creator',
  'Professional',
  'Business',
  'Student',
];

export interface ExperienceItem {
  role: string;
  company: string;
  period: string;
  summary?: string;
}

export interface EducationItem {
  school: string;
  degree: string;
  period: string;
}

export interface StructuredSkill {
  id: string;
  name: string;
}

export interface StructuredExperience {
  id: string;
  role: string;
  company: string;
  location: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  summary: string;
}

export interface StructuredEducation {
  id: string;
  school: string;
  degree: string;
  fieldOfStudy: string;
  startYear: string;
  endYear: string;
}

export interface StructuredCertification {
  id: string;
  name: string;
  issuer: string;
  issueYear: string;
  credentialUrl: string;
}

export interface StructuredProject {
  id: string;
  title: string;
  category: string;
  summary: string;
  techStack: string[];
  liveUrl: string;
  repoUrl: string;
  featured: boolean;
}

export interface ProfileSettingsData {
  isPublic: boolean;
  whoCanConnect: 'everyone' | 'verified' | 'mutual';
  whoCanMessage: 'anyone' | 'connections' | 'nobody';
  visibility: 'searchable' | 'followers' | 'hidden';
  emailNotifications: boolean;
  blockedUsers: string[];
}

export interface BackendAuthUser {
  id: string;
  fullName: string;
  username: string;
  email: string;
  accountType: AccountType;
  role: 'creator' | 'admin';
  emailVerified: boolean;
  onboardingCompleted: boolean;
  status: 'active' | 'deactivated';
  avatarUrl: string;
}

export interface BackendFullProfile {
  userId: string;
  fullName: string;
  username: string;
  headline: string;
  bio: string;
  avatarUrl: string;
  coverUrl: string;
  location: string;
  website: string;
  industry: string;
  professionalCategory: string;
  accountType: AccountType;
  languages: string[];
  networkingGoals: string[];
  portfolioLinks: string[];
  verified: boolean;
  skills: StructuredSkill[];
  experiences: StructuredExperience[];
  educations: StructuredEducation[];
  certifications: StructuredCertification[];
  projects: StructuredProject[];
  settings?: ProfileSettingsData;
  updatedAt: string;
  isPrivateRestricted?: boolean;
}

export interface UserPrivate {
  uid: string;
  email: string;
  role: 'creator' | 'admin';
  privacyShowVisits: boolean;
  privacyDmPreference: 'anyone' | 'connections';
  blockedUids: string[];
  notificationsEnabled: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Profile {
  uid: string;
  displayName: string;
  handle: string;
  headline: string;
  bio: string;
  location: string;
  industry: string;
  professionalCategory?: string;
  accountType?: AccountType;
  website?: string;
  languages?: string[];
  portfolioLinks?: string[];
  photoUrl?: string;
  coverUrl?: string;
  introVideoUrl?: string;
  skills: string[];
  networkingGoals: string[];
  experience?: ExperienceItem[];
  education?: EducationItem[];
  certifications?: string[];
  followersCount: number;
  followingCount: number;
  connectionsCount: number;
  verified: boolean;
  isDemo: boolean;
  status: 'active' | 'suspended';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VideoPost {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorHeadline?: string;
  authorPhotoUrl?: string;
  authorVerified?: boolean;
  title: string;
  caption: string;
  hashtags: string[];
  category: VideoCategory;
  mediaUrl: string;
  mediaType: 'video' | 'image' | 'showcase';
  thumbnailUrl?: string;
  location?: string;
  projectLink?: string;
  likesCount: number;
  commentsCount: number;
  savesCount: number;
  sharesCount: number;
  pinned: boolean;
  isDemo: boolean;
  status: 'published' | 'draft' | 'removed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CommentItem {
  id: string;
  videoId: string;
  authorId: string;
  authorName: string;
  authorPhotoUrl?: string;
  text: string;
  createdAt?: unknown;
}

export interface ProjectItem {
  id: string;
  ownerId: string;
  ownerName: string;
  title: string;
  summary: string;
  category: string;
  techStack: string[];
  liveUrl?: string;
  repoUrl?: string;
  coverUrl?: string;
  featured: boolean;
  status: 'active' | 'archived';
  isDemo: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ConnectionItem {
  id: string;
  requesterId: string;
  recipientId: string;
  participants: string[];
  whyConnect: string;
  goal: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ConversationItem {
  id: string;
  participants: string[];
  participantNames?: Record<string, string>;
  participantPhotos?: Record<string, string>;
  lastMessage: string;
  lastSenderId: string;
  unreadBy?: string[];
  updatedAt?: unknown;
  createdAt?: unknown;
}

export interface MessageItem {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  text: string;
  sharedType: 'none' | 'video' | 'project' | 'profile';
  sharedRefId?: string;
  sharedTitle?: string;
  status: 'sent' | 'delivered' | 'read';
  createdAt?: unknown;
}

export interface OpportunityItem {
  id: string;
  creatorId: string;
  creatorName: string;
  creatorPhotoUrl?: string;
  company: string;
  title: string;
  description: string;
  type: OpportunityType;
  industry: string;
  location: string;
  compensation?: string;
  skills: string[];
  status: 'open' | 'closed';
  isDemo: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ApplicationItem {
  id: string;
  opportunityId: string;
  applicantId: string;
  applicantName: string;
  applicantHeadline?: string;
  note: string;
  portfolioUrl?: string;
  status: 'submitted' | 'reviewing' | 'accepted' | 'declined';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CommunityItem {
  id: string;
  creatorId: string;
  name: string;
  industry: string;
  description: string;
  memberCount: number;
  status: 'active' | 'archived';
  isDemo: boolean;
  createdAt?: unknown;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  actorId: string;
  actorName: string;
  actorPhotoUrl?: string;
  type:
    | 'follow'
    | 'connection_request'
    | 'connection_accepted'
    | 'like'
    | 'comment'
    | 'message'
    | 'opportunity'
    | 'profile_visit'
    | 'collaboration';
  title: string;
  body: string;
  targetPath?: string;
  read: boolean;
  createdAt?: unknown;
}

export interface ReportItem {
  id: string;
  reporterId: string;
  targetType: 'video' | 'user' | 'opportunity';
  targetId: string;
  reason: string;
  details?: string;
  status: 'open' | 'resolved' | 'dismissed';
  createdAt?: unknown;
  updatedAt?: unknown;
}
