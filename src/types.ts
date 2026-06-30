export interface IssueReport {
  id: string;
  title: string;
  description: string;
  category: string;
  status: string;
  severity: string;
  locationName: string;
  coordinates: [number, number]; // [lat, lng]
  votes: number;
  userVoted: boolean;
  reporterName: string;
  reporterAvatar: string;
  timestamp: string;
  imageUrl?: string;
  department: string;
  slaHours: number;
  resolutionDate?: string;
  commentsCount: number;
  aiReasoning?: string;
  duplicateStatus?: string;
}

export interface UserProfile {
  name: string;
  email: string;
  avatar: string;
  level: number;
  points: number;
  badges: string[];
  role: "citizen" | "officer";
}

export interface Challenge {
  id: string;
  title: string;
  description: string;
  points: number;
  progress: number; // 0 to 100
  completed: boolean;
}

export interface LeaderboardUser {
  rank: number;
  name: string;
  avatar: string;
  level: number;
  badges: string[];
  points: number;
}

export interface ChatMessage {
  id: string;
  sender: "user" | "bot";
  text: string;
  timestamp: string;
}
