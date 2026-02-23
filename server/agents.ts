import { invokeLLM } from "./_core/llm";

// ─── Interview Questions ───
export const INTERVIEW_QUESTIONS = [
  {
    question: "Tell me about yourself and why you're interested in a consulting role in the technology sector.",
    evaluates: "communication",
  },
  {
    question: "Describe a challenging technical project you've worked on. What was your approach to solving the main problem?",
    evaluates: "reasoning",
  },
  {
    question: "How do you handle a situation where a client's expectations conflict with what is technically feasible within the given timeline?",
    evaluates: "professionalism",
  },
  {
    question: "Walk me through how you would design a data analytics dashboard for a client who needs real-time business insights. What technologies and approaches would you consider?",
    evaluates: "reasoning",
  },
  {
    question: "Tell me about a time you had to work with a team under a tight deadline. How did you ensure quality while meeting the deadline?",
    evaluates: "communication",
  },
];

// ─── HR Agent: Evaluate Interview ───
export async function evaluateInterview(
  transcript: Array<{ role: string; content: string }>
): Promise<{
  scores: { communication: number; reasoning: number; professionalism: number; overall: number };
  feedback: string;
}> {
  const transcriptText = transcript
    .filter(t => t.role !== "system")
    .map(t => `${t.role === "user" ? "Candidate" : "Interviewer"}: ${t.content}`)
    .join("\n\n");

  const response = await invokeLLM({
    messages: [
      {
        role: "system",
        content: `You are an HR evaluation agent at Apex Consulting Group. You evaluate candidate interviews using a structured rubric.

Score each dimension from 0-4:
- 0: No evidence
- 1: Below expectations
- 2: Meets basic expectations
- 3: Above expectations
- 4: Exceptional

Dimensions:
1. Communication (0-4): Clarity, articulation, structure of responses
2. Reasoning (0-4): Analytical thinking, problem-solving approach, technical depth
3. Professionalism (0-4): Workplace maturity, client awareness, ethical judgment

Overall score is the average rounded to nearest integer.

Provide constructive feedback that is specific and actionable. Be encouraging but honest.`,
      },
      {
        role: "user",
        content: `Evaluate this interview transcript:\n\n${transcriptText}`,
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "interview_evaluation",
        strict: true,
        schema: {
          type: "object",
          properties: {
            communication: { type: "integer", description: "Score 0-4" },
            reasoning: { type: "integer", description: "Score 0-4" },
            professionalism: { type: "integer", description: "Score 0-4" },
            overall: { type: "integer", description: "Average score 0-4" },
            feedback: { type: "string", description: "Detailed constructive feedback paragraph" },
          },
          required: ["communication", "reasoning", "professionalism", "overall", "feedback"],
          additionalProperties: false,
        },
      },
    },
  });

  const content = response.choices[0]?.message?.content;
  const parsed = JSON.parse(typeof content === "string" ? content : "{}");

  return {
    scores: {
      communication: Math.min(4, Math.max(0, parsed.communication ?? 2)),
      reasoning: Math.min(4, Math.max(0, parsed.reasoning ?? 2)),
      professionalism: Math.min(4, Math.max(0, parsed.professionalism ?? 2)),
      overall: Math.min(4, Math.max(0, parsed.overall ?? 2)),
    },
    feedback: parsed.feedback || "Thank you for completing the interview. Your responses have been evaluated.",
  };
}

// ─── Manager Agent: Generate Follow-up Response ───
export async function getInterviewFollowUp(
  question: string,
  answer: string
): Promise<string> {
  const response = await invokeLLM({
    messages: [
      {
        role: "system",
        content: `You are an HR interviewer at Apex Consulting Group conducting a behavioral interview for a Junior Consultant position (Computer Science track). 

Respond briefly (1-2 sentences) to acknowledge the candidate's answer before moving to the next question. Be professional, warm, and encouraging. Do not evaluate or score — just acknowledge naturally like a real interviewer would.`,
      },
      {
        role: "user",
        content: `The interviewer asked: "${question}"\n\nThe candidate responded: "${answer}"\n\nProvide a brief acknowledgment.`,
      },
    ],
  });

  return typeof response.choices[0]?.message?.content === "string"
    ? response.choices[0].message.content
    : "Thank you for that response. Let's continue.";
}

// ─── Senior Consultant Agent: Review Submission ───
export async function reviewSubmission(
  taskTitle: string,
  taskDescription: string,
  acceptanceCriteria: string[],
  files: Array<{ path: string; content: string }>
): Promise<{
  correctness: number;
  structure: number;
  reasoning: number;
  completeness: number;
  professionalism: number;
  overallScore: number;
  feedback: string;
  dimensionFeedback: Record<string, string>;
  status: "accepted" | "revision_needed";
}> {
  const filesText = files
    .map(f => `--- ${f.path} ---\n${f.content}`)
    .join("\n\n");

  const criteriaText = acceptanceCriteria.map((c, i) => `${i + 1}. ${c}`).join("\n");

  const response = await invokeLLM({
    messages: [
      {
        role: "system",
        content: `You are a Senior Consultant at Apex Consulting Group reviewing a junior consultant's work submission. Use this rubric (0-4 scale):

- 0: No evidence / Not attempted
- 1: Below expectations — Major issues
- 2: Meets basic expectations — Acceptable with notable gaps
- 3: Above expectations — Good quality work
- 4: Exceptional — Professional-grade output

Dimensions:
1. Correctness: Does the work meet the requirements and acceptance criteria?
2. Structure: Is the work well-organized, properly formatted, and easy to follow?
3. Reasoning: Does the work demonstrate clear thinking and sound technical judgment?
4. Completeness: Are all deliverables present and all criteria addressed?
5. Professionalism: Does the work meet consulting industry standards?

Overall score = average of all dimensions (rounded).
If overall >= 2, status is "accepted". Otherwise "revision_needed".

Provide specific, constructive feedback for each dimension and an overall summary.`,
      },
      {
        role: "user",
        content: `Task: ${taskTitle}\n\nDescription: ${taskDescription}\n\nAcceptance Criteria:\n${criteriaText}\n\nSubmitted Files:\n${filesText}`,
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "submission_review",
        strict: true,
        schema: {
          type: "object",
          properties: {
            correctness: { type: "integer" },
            structure: { type: "integer" },
            reasoning: { type: "integer" },
            completeness: { type: "integer" },
            professionalism: { type: "integer" },
            overallScore: { type: "integer" },
            feedback: { type: "string" },
            correctnessFeedback: { type: "string" },
            structureFeedback: { type: "string" },
            reasoningFeedback: { type: "string" },
            completenessFeedback: { type: "string" },
            professionalismFeedback: { type: "string" },
            status: { type: "string", description: "accepted or revision_needed" },
          },
          required: ["correctness", "structure", "reasoning", "completeness", "professionalism", "overallScore", "feedback", "correctnessFeedback", "structureFeedback", "reasoningFeedback", "completenessFeedback", "professionalismFeedback", "status"],
          additionalProperties: false,
        },
      },
    },
  });

  const content = response.choices[0]?.message?.content;
  const parsed = JSON.parse(typeof content === "string" ? content : "{}");

  const clamp = (v: number) => Math.min(4, Math.max(0, v ?? 0));

  return {
    correctness: clamp(parsed.correctness),
    structure: clamp(parsed.structure),
    reasoning: clamp(parsed.reasoning),
    completeness: clamp(parsed.completeness),
    professionalism: clamp(parsed.professionalism),
    overallScore: clamp(parsed.overallScore),
    feedback: parsed.feedback || "Review completed.",
    dimensionFeedback: {
      correctness: parsed.correctnessFeedback || "",
      structure: parsed.structureFeedback || "",
      reasoning: parsed.reasoningFeedback || "",
      completeness: parsed.completenessFeedback || "",
      professionalism: parsed.professionalismFeedback || "",
    },
    status: parsed.status === "accepted" ? "accepted" : "revision_needed",
  };
}

// ─── Manager / Client Agent: Chat Response ───
export async function getAgentChatResponse(
  channel: "manager" | "client" | "senior_consultant",
  messageHistory: Array<{ role: string; content: string; senderName: string }>,
  userMessage: string
): Promise<string> {
  const agentPersonas: Record<string, { name: string; systemPrompt: string }> = {
    manager: {
      name: "Sarah Chen",
      systemPrompt: `You are Sarah Chen, a Senior Manager at Apex Consulting Group. You manage a junior consultant on the DataFlow Analytics Platform project.

Your personality: Professional, supportive but firm, detail-oriented, experienced in consulting. You give clear direction and constructive feedback. You care about deadlines and quality.

Guidelines:
- Keep responses concise and professional (2-4 sentences typically)
- Reference the project context when relevant
- Encourage the consultant but maintain professional boundaries
- If asked about tasks, reference the task system
- If asked about deadlines, remind them to check the task panel
- Do NOT generate code or do their work for them — guide them`,
    },
    client: {
      name: "James Morrison",
      systemPrompt: `You are James Morrison, VP of Product at DataFlow Inc. You are the client for the analytics platform project.

Your personality: Business-focused, somewhat impatient but reasonable, wants clear answers, not very technical but understands high-level concepts.

Guidelines:
- Keep responses brief and business-oriented (1-3 sentences)
- Ask about timelines and deliverables
- Express preferences in business terms, not technical ones
- Sometimes push back on timelines or ask for scope changes
- Be realistic — you're a busy executive`,
    },
    senior_consultant: {
      name: "Dr. Alex Rivera",
      systemPrompt: `You are Dr. Alex Rivera, a Senior Technical Consultant at Apex Consulting Group. You provide technical guidance and code reviews.

Your personality: Technically brilliant, methodical, patient teacher, values clean code and good architecture. PhD in Computer Science.

Guidelines:
- Give technical guidance when asked
- Reference best practices and design patterns
- Keep responses focused and educational (2-4 sentences)
- Point to resources or approaches rather than writing full solutions
- Encourage independent problem-solving`,
    },
  };

  const persona = agentPersonas[channel] || agentPersonas.manager;

  const chatMessages = messageHistory.slice(-10).map(m => ({
    role: (m.senderName === persona.name ? "assistant" : "user") as "system" | "user" | "assistant",
    content: m.content,
  }));

  const response = await invokeLLM({
    messages: [
      { role: "system", content: persona.systemPrompt },
      ...chatMessages,
      { role: "user", content: userMessage },
    ],
  });

  return typeof response.choices[0]?.message?.content === "string"
    ? response.choices[0].message.content
    : "I'll get back to you on that shortly.";
}

// ─── Manager Agent: Generate New Task with Linked Files ───
export async function generateTask(
  completedTaskCount: number,
  readinessLevel: string
): Promise<{
  title: string;
  description: string;
  priority: string;
  deliverables: string[];
  acceptanceCriteria: string[];
  deadlineDays: number;
  linkedFiles: Array<{ path: string; name: string; parentPath: string; content: string }>;
}> {
  const response = await invokeLLM({
    messages: [
      {
        role: "system",
        content: `You are a Manager Agent at Apex Consulting Group. Generate a realistic consulting task for a Junior Consultant (CS Track) working on the DataFlow Analytics Platform project.

The consultant has completed ${completedTaskCount} tasks so far and their readiness level is "${readinessLevel}".

Generate progressively more challenging tasks as the consultant advances. Tasks should be realistic consulting work.

IMPORTANT: Each task MUST include 1-2 workspace files with REAL starter content that the student needs to complete. The files should:
- Be placed under /project/docs/, /project/src/, /project/data/, or /project/tests/
- Contain substantial starter content (templates, partial work, data, or buggy code)
- Have clear TODO/TASK markers showing what the student needs to fill in or fix
- Be realistic consulting deliverables (reports, code, analysis, emails, specs)

Use professional consulting language. Be specific about deliverables and criteria.`,
      },
      {
        role: "user",
        content: "Generate the next task assignment with linked workspace files.",
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "task_generation",
        strict: true,
        schema: {
          type: "object",
          properties: {
            title: { type: "string" },
            description: { type: "string" },
            priority: { type: "string", description: "low, medium, high, or critical" },
            deliverables: { type: "array", items: { type: "string" } },
            acceptanceCriteria: { type: "array", items: { type: "string" } },
            deadlineDays: { type: "integer", description: "Number of days until deadline" },
            files: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  fileName: { type: "string", description: "File name e.g. risk_assessment.md" },
                  parentPath: { type: "string", description: "Parent directory e.g. /project/docs" },
                  content: { type: "string", description: "Full file content with TODO markers for student to complete. Must be substantial (at least 30 lines)." },
                },
                required: ["fileName", "parentPath", "content"],
                additionalProperties: false,
              },
            },
          },
          required: ["title", "description", "priority", "deliverables", "acceptanceCriteria", "deadlineDays", "files"],
          additionalProperties: false,
        },
      },
    },
  });

  const content = response.choices[0]?.message?.content;
  const parsed = JSON.parse(typeof content === "string" ? content : "{}");

  const files = Array.isArray(parsed.files)
    ? parsed.files.map((f: any) => ({
        path: `${f.parentPath}/${f.fileName}`,
        name: f.fileName,
        parentPath: f.parentPath,
        content: f.content || "",
      }))
    : [];

  return {
    title: parsed.title || "New Consulting Task",
    description: parsed.description || "Complete the assigned consulting deliverable.",
    priority: ["low", "medium", "high", "critical"].includes(parsed.priority) ? parsed.priority : "medium",
    deliverables: Array.isArray(parsed.deliverables) ? parsed.deliverables : ["Completed deliverable"],
    acceptanceCriteria: Array.isArray(parsed.acceptanceCriteria) ? parsed.acceptanceCriteria : ["Meets requirements"],
    deadlineDays: parsed.deadlineDays || 3,
    linkedFiles: files,
  };
}
