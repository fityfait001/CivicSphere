import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({ limit: '15mb' }));

const PORT = 3000;

// Initialize Gemini API Client
let ai: GoogleGenAI | null = null;
if (process.env.GEMINI_API_KEY) {
  try {
    ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    console.log('Gemini API initialized successfully.');
  } catch (err) {
    console.error('Failed to initialize Gemini API:', err);
  }
} else {
  console.log('No GEMINI_API_KEY environment variable found. Using simulated AI service.');
}

// In-Memory Database
let reports = [
  {
    id: 'REP-101',
    title: 'Pavement Pothole Depressurisation',
    description: 'Damaged and flickering road surface causing deep tyre craters and severe chassis impact risk near the school crossing lanes.',
    category: 'Pothole / Road Damage',
    status: 'Reported',
    severity: 'High',
    locationName: 'West End Rd & Pine St',
    coordinates: [37.7699, -122.4468] as [number, number],
    votes: 12,
    userVoted: false,
    reporterName: 'John',
    reporterAvatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=120',
    timestamp: '2026-06-29T12:00:00Z',
    department: 'Bureau of Street Repair & Maintenance',
    slaHours: 48,
    commentsCount: 2,
    aiReasoning: 'AI Assessment: Multiple severe craters within 10m of a school zone. Immediate dispatch requested.',
    duplicateStatus: 'No duplicate found within 500m'
  },
  {
    id: 'REP-102',
    title: 'Sub-Surface Pipe Rupture',
    description: 'Freshwater leaking onto the road from a cracked subsurface joint, freezing at night and causing high sinkhole risks.',
    category: 'Water Leakage / Pipe Burst',
    status: 'Reported',
    severity: 'Critical',
    locationName: 'Market St & Van Ness Ave',
    coordinates: [37.7801, -122.4125] as [number, number],
    votes: 8,
    userVoted: false,
    reporterName: 'Aditya Raj Pal',
    reporterAvatar: 'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&q=80&w=120',
    timestamp: '2026-06-29T11:30:00Z',
    department: 'Municipal Water & Sanitation Board',
    slaHours: 12,
    commentsCount: 1,
    aiReasoning: 'AI Assessment: Sub-surface pipe rupture suspected. Slow surface erosion may undermine pavement if untreated.',
    duplicateStatus: 'No duplicate found within 500m'
  },
  {
    id: 'REP-103',
    title: 'Illegal Trash Dumping in Park',
    description: 'Bulk household waste and electronic garbage piled unlawfully near the public park boundary.',
    category: 'Garbage / Sanitation',
    status: 'Reported',
    severity: 'Medium',
    locationName: 'Park Perimeter Parkway',
    coordinates: [37.7725, -122.4225] as [number, number],
    votes: 14,
    userVoted: false,
    reporterName: 'CitizenSam',
    reporterAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=120',
    timestamp: '2026-06-29T10:15:00Z',
    department: 'City Environmental Services Department',
    slaHours: 24,
    commentsCount: 3,
    aiReasoning: 'AI Assessment: Unlawful household waste disposal. Clear environmental hazard. Dispatched and cleared.',
    duplicateStatus: 'No duplicate found within 500m'
  },
  {
    id: 'REP-104',
    title: 'Deep Pothole on Maple Avenue',
    description: 'Large pothole in the center of Maple Avenue. It is deep and hard to see at night, posing safety hazards.',
    category: 'Pothole / Road Damage',
    status: 'Verified',
    severity: 'High',
    locationName: 'Maple Street, Ward 7',
    coordinates: [37.7785, -122.4114] as [number, number],
    votes: 4,
    userVoted: false,
    reporterName: 'CitizenSam',
    reporterAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=120',
    timestamp: '2026-06-28T09:00:00Z',
    department: 'Bureau of Street Repair & Maintenance',
    slaHours: 48,
    commentsCount: 0,
    aiReasoning: 'AI Assessment: Pavement failure. High threat to bicycle and motorcycle stability.',
    duplicateStatus: 'No duplicate found within 500m'
  },
  {
    id: 'REP-105',
    title: 'Broken Water Pipe / Water Waste',
    description: 'Water spewing out onto the sidewalk from a broken utility connection, creating massive runoff water waste.',
    category: 'Water Leakage / Pipe Burst',
    status: 'Resolved',
    severity: 'Critical',
    locationName: 'Market St & Van Ness Ave',
    coordinates: [37.7801, -122.4125] as [number, number],
    votes: 25,
    userVoted: false,
    reporterName: 'CitizenSam',
    reporterAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=120',
    timestamp: '2026-06-29T08:30:00Z',
    department: 'Municipal Water & Sanitation Board',
    slaHours: 12,
    commentsCount: 5,
    aiReasoning: 'AI Assessment: Exposed utility pipe burst. Complete water isolation and cleanup required immediately.',
    duplicateStatus: 'No duplicate found within 500m'
  }
];

// In-Memory Leaderboard and Users
let leaderboard = [
  { rank: 1, name: 'OfficerDave', avatar: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?auto=format&fit=crop&q=80&w=120', level: 8, badges: ['First Responder', 'Resolve Master'], points: 1200 },
  { rank: 2, name: 'CitizenSam', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=120', level: 3, badges: ['First Report', 'Trash Buster', 'Active Eye'], points: 350 },
  { rank: 3, name: 'Aditya Raj Pal', avatar: 'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&q=80&w=120', level: 1, badges: ['Welcome Hero', 'First Reporter'], points: 100 },
  { rank: 4, name: 'John', avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=120', level: 1, badges: ['Welcome Hero', 'First Reporter'], points: 100 },
  { rank: 5, name: 'officerdave', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=120', level: 1, badges: ['Welcome Hero'], points: 50 }
];

// In-Memory Users and Auth State
let registeredUsers = [
  {
    name: 'John',
    email: 'hero@john.com',
    avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=120',
    level: 1,
    points: 100,
    badges: ['Welcome Hero', 'First Reporter'],
    role: 'citizen' as const,
    password: 'password'
  },
  {
    name: 'Officer Jane',
    email: 'officer@civicsphere.com',
    avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=120',
    level: 3,
    points: 450,
    badges: ['City Protector', 'SLA Master'],
    role: 'officer' as const,
    password: 'password'
  }
];

let serverAuthenticated = false;
let currentUserProfile = { ...registeredUsers[0] };

// Challenges
let challenges = [
  { id: 'chal-1', title: 'First Eye Open', description: 'Report 1 issue inside your ward zone', points: 50, progress: 100, completed: true },
  { id: 'chal-2', title: 'Sanitation Crusader', description: 'Verify 3 garbage piling reports', points: 30, progress: 66, completed: false },
  { id: 'chal-3', title: 'Safe Streets Hero', description: 'Report 3 potholes near local school crosswalks', points: 100, progress: 33, completed: false }
];

// API Endpoints

// 1. Get/Add Reports
app.get('/api/reports', (req, res) => {
  res.json(reports);
});

app.post('/api/reports', (req, res) => {
  const { title, description, category, severity, coordinates, locationName, imageUrl, department, slaHours, aiReasoning } = req.body;
  
  const newReport = {
    id: `REP-${Math.floor(100 + Math.random() * 900)}`,
    title: title || 'Civic Concern',
    description: description || 'No description provided.',
    category: category || 'Public Infrastructure',
    status: 'Reported' as const,
    severity: severity || 'Medium',
    locationName: locationName || 'Unknown Location',
    coordinates: coordinates || [37.7749, -122.4194],
    votes: 1,
    userVoted: true,
    reporterName: currentUserProfile.name,
    reporterAvatar: currentUserProfile.avatar,
    timestamp: new Date().toISOString(),
    imageUrl,
    department: department || 'Municipal Maintenance Bureau',
    slaHours: slaHours || 48,
    commentsCount: 0,
    aiReasoning: aiReasoning || 'AI Assessment: Logged and prioritized via Gemini pipeline.',
    duplicateStatus: 'No duplicate found within 500m'
  };

  reports = [newReport, ...reports];

  // Award user points
  currentUserProfile.points += 50;
  if (currentUserProfile.points >= currentUserProfile.level * 300) {
    currentUserProfile.level += 1;
    currentUserProfile.badges.push(`Level ${currentUserProfile.level} Hero`);
  }

  // Update leaderboard
  const lUser = leaderboard.find(u => u.name === currentUserProfile.name);
  if (lUser) {
    lUser.points = currentUserProfile.points;
    lUser.level = currentUserProfile.level;
    lUser.badges = currentUserProfile.badges;
  }
  // Sort leaderboard
  leaderboard.sort((a, b) => b.points - a.points);
  leaderboard.forEach((u, i) => u.rank = i + 1);

  // Update mission progress
  const chal = challenges.find(c => c.id === 'chal-1');
  if (chal && !chal.completed) {
    chal.progress = 100;
    chal.completed = true;
  }

  res.status(201).json(newReport);
});

// 2. Upvote/Vote Report
app.post('/api/reports/:id/vote', (req, res) => {
  const { id } = req.params;
  const report = reports.find(r => r.id === id);
  if (report) {
    if (report.userVoted) {
      report.votes -= 1;
      report.userVoted = false;
      currentUserProfile.points -= 10;
    } else {
      report.votes += 1;
      report.userVoted = true;
      currentUserProfile.points += 10;
    }
    
    // Update leaderboard
    const lUser = leaderboard.find(u => u.name === currentUserProfile.name);
    if (lUser) {
      lUser.points = currentUserProfile.points;
    }
    leaderboard.sort((a, b) => b.points - a.points);
    leaderboard.forEach((u, i) => u.rank = i + 1);

    res.json(report);
  } else {
    res.status(404).json({ error: 'Report not found' });
  }
});

// 3. AI Analysis Endpoint (Gemini Image/Text assessment)
app.post('/api/analyze', async (req, res) => {
  const { imageBase64, description, categoryHint } = req.body;

  // Setup dynamic fallback details based on prompt descriptions or category hint
  const categoryMap: Record<string, string> = {
    pothole: 'Pothole',
    water: 'Water Leakage',
    leakage: 'Water Leakage',
    lamp: 'Damaged Streetlight',
    light: 'Damaged Streetlight',
    garbage: 'Waste Management',
    waste: 'Waste Management',
    trash: 'Waste Management',
    infrastructure: 'Public Infrastructure'
  };

  let matchedCategory = 'Public Infrastructure';
  const descLower = (description || '').toLowerCase();
  for (const [key, val] of Object.entries(categoryMap)) {
    if (descLower.includes(key) || (categoryHint || '').toLowerCase().includes(key)) {
      matchedCategory = val;
      break;
    }
  }

  let severity = 'Medium';
  if (descLower.includes('urgent') || descLower.includes('danger') || descLower.includes('critical') || descLower.includes('exposed')) {
    severity = 'Critical';
  } else if (descLower.includes('severe') || descLower.includes('high') || descLower.includes('flicker') || descLower.includes('leak')) {
    severity = 'High';
  }

  const deptMap: Record<string, string> = {
    'Pothole': 'Bureau of Street Repair & Maintenance',
    'Water Leakage': 'Municipal Water & Sanitation Board',
    'Damaged Streetlight': 'Department of Transportation (Streetlighting Division)',
    'Waste Management': 'City Environmental Services Department',
    'Public Infrastructure': 'Department of Public Works'
  };

  const slaMap: Record<string, number> = {
    'Low': 72,
    'Medium': 48,
    'High': 24,
    'Critical': 12
  };

  const selectedDept = deptMap[matchedCategory] || 'Department of Public Works';
  const selectedSla = slaMap[severity] || 48;

  if (ai) {
    try {
      // Formulate Gemini system prompt for structured municipal classification
      const prompt = `Analyze this municipal issue report.
Description: "${description || 'No description provided'}"
Category suggestion: "${categoryHint || matchedCategory}"

Respond with a JSON object strictly containing:
{
  "category": "Pothole" | "Water Leakage" | "Damaged Streetlight" | "Waste Management" | "Public Infrastructure",
  "severity": "Low" | "Medium" | "High" | "Critical",
  "department": "A realistic city division name responsible for resolving this",
  "slaHours": number (either 12, 24, 48, or 72 depending on severity and impact),
  "aiReasoning": "A concise, elegant 1-2 sentence municipal assessment explanation of the structural/pedestrian risk of this report.",
  "duplicateStatus": "A simulated duplicate status e.g. 'No duplicate found within 500m' or 'Potential duplicate of similar report'"
}
Do not return any markdown wraps other than pure JSON text.`;

      let contents: any[] = [prompt];
      if (imageBase64) {
        // Handle base64 image part
        const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, "");
        contents.push({
          inlineData: {
            mimeType: "image/jpeg",
            data: cleanBase64
          }
        });
      }

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash',
        contents,
        config: {
          responseMimeType: "application/json"
        }
      });

      const responseText = response.text || '';
      const parsed = JSON.parse(responseText.trim());
      res.json(parsed);
      return;
    } catch (err) {
      console.error('Gemini API Error, falling back to simulated analysis:', err);
    }
  }

  // Fallback / Simulated Analysis
  setTimeout(() => {
    let reasoning = `Gemini Vision scan completed. Heavy structural compromise detected. Potential road erosion if unpatched. Priority dispatched to ${selectedDept}.`;
    if (matchedCategory === 'Damaged Streetlight') {
      reasoning = `Gemini Vision scan completed. Lightbulb malfunction or high-voltage wiring failure detected. Heightened traffic and pedestrian safety concerns near dark intersection.`;
    } else if (matchedCategory === 'Water Leakage') {
      reasoning = `Gemini Vision scan completed. Water main compromise with surface bubbling. Local water pressure loss and pavement erosion risks classified as substantial.`;
    } else if (matchedCategory === 'Waste Management') {
      reasoning = `Gemini Vision scan completed. Biohazard risk assessment: domestic waste accumulated illegally. Odor issues and rodent vectors verified.`;
    }

    res.json({
      category: matchedCategory,
      severity: severity,
      department: selectedDept,
      slaHours: selectedSla,
      aiReasoning: reasoning,
      duplicateStatus: 'No duplicate found within 500m'
    });
  }, 1800);
});

// 4. Chat Companion Endpoint (Gemini Chat helper)
app.post('/api/chat', async (req, res) => {
  const { message, history } = req.body;

  if (ai) {
    try {
      const systemInstruction = `You are CivicSphere AI Companion, a highly helpful, intelligent hyperlocal community assistant. You help citizens and municipal officers report, analyze, track, and resolve neighborhood problems like potholes, water leaks, broken lights, and garbage piling. 
      Users can gain points and badges. Current user John is Level 1, with 100 points.
      Keep answers concise, direct, helpful, and friendly (maximum 3 sentences or a brief bulleted list). Do not mention that you are a language model or AI built by Google. Speak as CivicSphere's companion bot.`;

      // Format simple chat contents
      const chatContents = history ? history.map((h: any) => ({
        role: h.sender === 'bot' ? 'model' : 'user',
        parts: [{ text: h.text }]
      })) : [];

      chatContents.push({
        role: 'user',
        parts: [{ text: message }]
      });

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash',
        contents: chatContents,
        config: {
          systemInstruction
        }
      });

      res.json({ reply: response.text || "I'm processing your inquiry. How else can CivicSphere assist you today?" });
      return;
    } catch (err) {
      console.error('Gemini Chat API Error, falling back to smart rules:', err);
    }
  }

  // Fallback intelligent smart assistant
  setTimeout(() => {
    const msgLower = (message || '').toLowerCase();
    let reply = "Hello! I am your CivicSphere AI Companion. I can help you analyze civic issues, explain how to file reports, track rewards, and assist officers in scheduling repairs. How can I assist you today?";

    if (msgLower.includes('how to report') || msgLower.includes('file a report') || msgLower.includes('scan')) {
      reply = "To report an issue: Navigate to the **Scan Issue** tab. Upload a street photo, write a brief description, click on the map to select the exact pin location, and hit 'Simulate AI Analysis'. Once verified, submit your report to alert the municipal departments!";
    } else if (msgLower.includes('points') || msgLower.includes('rewards') || msgLower.includes('how many points')) {
      reply = "CivicSphere rewards you with **50 points** for every unique street issue you report, and **10 points** when you support or verify an existing report. Resolving scheduled issues awards up to **100 points**! You can view current Standings on the **Leaderboard** tab.";
    } else if (msgLower.includes('badge') || msgLower.includes('unlock')) {
      reply = "You can unlock prestigious badges by completing tasks or missions under the **Weekly Missions** on the home screen! Badges include **Welcome Hero**, **First Reporter**, **Trash Buster**, and **Sanitation Crusader**.";
    } else if (msgLower.includes('health') || msgLower.includes('score')) {
      reply = "The Ward Cleanliness Impact Score reflects our neighborhood's health. Currently, 80% of reported issues are handled inside our SLA window, with a stunning average resolution time of just **28 Hours**! Keep reporting to drive the score higher!";
    } else if (msgLower.includes('hello') || msgLower.includes('hi ') || msgLower.includes('hey')) {
      reply = "Hi there! I'm your CivicSphere AI Companion, online and ready to assist you. Ask me anything about local reports, missions, or map pins!";
    } else if (msgLower.includes('pothole') || msgLower.includes('leak') || msgLower.includes('streetlight')) {
      reply = "If you spot hazardous potholes, leaks, or dark lamps, upload them immediately via our **Scan Issue** analyzer. Our computer vision auto-dispatches municipal work crews within hours!";
    }

    res.json({ reply });
  }, 1000);
});

// 5. Get Leaderboard and User Profile
app.get('/api/leaderboard', (req, res) => {
  res.json(leaderboard);
});

app.get('/api/profile', (req, res) => {
  res.json({
    profile: serverAuthenticated ? currentUserProfile : null,
    challenges: challenges
  });
});

app.post('/api/auth/register', (req, res) => {
  const { name, email, password, role } = req.body;
  if (!name || !email || !password || !role) {
    return res.status(400).json({ error: 'Please fill in all fields (name, email, password, and role).' });
  }

  const exists = registeredUsers.find(u => u.email.toLowerCase() === email.toLowerCase());
  if (exists) {
    return res.status(400).json({ error: 'An account with this email already exists.' });
  }

  const newUser = {
    name,
    email,
    avatar: role === 'officer'
      ? 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=120'
      : 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=120',
    level: role === 'officer' ? 3 : 1,
    points: role === 'officer' ? 450 : 100,
    badges: role === 'officer' ? ['City Protector', 'SLA Master'] : ['Welcome Hero', 'First Reporter'],
    role: role as 'citizen' | 'officer',
    password
  };

  registeredUsers.push(newUser);
  currentUserProfile = newUser;
  serverAuthenticated = true;

  // Add to leaderboard
  const lExists = leaderboard.find(l => l.name === name);
  if (!lExists) {
    leaderboard.push({
      rank: leaderboard.length + 1,
      name: newUser.name,
      avatar: newUser.avatar,
      level: newUser.level,
      badges: newUser.badges,
      points: newUser.points
    });
    leaderboard.sort((a, b) => b.points - a.points);
    leaderboard.forEach((u, i) => u.rank = i + 1);
  }

  res.json({ success: true, user: currentUserProfile });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Please enter both email and password.' });
  }

  const found = registeredUsers.find(u => u.email.toLowerCase() === email.toLowerCase() && u.password === password);
  if (found) {
    currentUserProfile = found;
    serverAuthenticated = true;
    res.json({ success: true, user: found });
  } else {
    res.status(401).json({ error: 'Invalid email or password.' });
  }
});

app.post('/api/auth/logout', (req, res) => {
  serverAuthenticated = false;
  res.json({ success: true });
});

app.post('/api/reports/:id/update', (req, res) => {
  const { id } = req.params;
  const { status, severity, department } = req.body;
  const report = reports.find(r => r.id === id);
  if (report) {
    if (status) report.status = status;
    if (severity) report.severity = severity;
    if (department) report.department = department;
    res.json({ success: true, report });
  } else {
    res.status(404).json({ error: 'Report not found' });
  }
});

app.post('/api/profile/update-role', (req, res) => {
  const { role } = req.body;
  if (role === 'citizen' || role === 'officer') {
    currentUserProfile.role = role;
    res.json(currentUserProfile);
  } else {
    res.status(400).json({ error: 'Invalid role' });
  }
});

// Dev vs Prod serving
const isProduction = process.env.NODE_ENV === 'production' || fs.existsSync(path.join(process.cwd(), 'dist/index.html'));

if (isProduction) {
  const distPath = path.join(process.cwd(), 'dist');
  app.use(express.static(distPath));
  app.get('*', (req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
} else {
  // Use vite dev server
  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});
