"use server";

import { redirect } from "next/navigation";
import { ready, firebaseRequest, startSession, clearSession, currentUser } from "@/lib/firebase/session";
import { prisma } from "@/lib/db";
import { createProject, normalizeProjectCode } from "@/lib/projects";

export async function logout(){clearSession();redirect('/sign-in')}
export async function finishGoogle(token:string){
  await startSession(token);
  redirect('/dashboard');
}
export async function signInWithPassword(formData: FormData) {
  try {
    const {idToken}=await firebaseRequest('signInWithPassword',{email:String(formData.get('email')).trim(),password:String(formData.get('password'))});
    await startSession(idToken);
  } catch {
    redirect('/sign-in?error=Check+your+password+and+verify+your+email');
  }
  redirect('/dashboard');
}

export async function signUpWithPassword(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if(!await ready())redirect("/sign-in");
  const confirm = String(formData.get("confirm") ?? "");
  const projectMode = String(formData.get("projectMode") ?? "JOIN");
  const projectName = String(formData.get("projectName") ?? "").trim();
  const projectCode = normalizeProjectCode(String(formData.get("projectCode") ?? ""));
  if (!email || !password) {
    redirect(`/sign-up?error=${encodeURIComponent("Email and password are required.")}`);
  }
  if (!password || password !== confirm) {
    redirect(`/sign-up?error=${encodeURIComponent("Passwords do not match")}`);
  }
  if (projectMode === "CREATE" && projectName.length < 2) {
    redirect(`/sign-up?error=${encodeURIComponent("Please enter your business or project name.")}`);
  }
  if (projectMode !== "CREATE" && !projectCode) {
    redirect(`/sign-up?error=${encodeURIComponent("Please enter the project number you were given.")}`);
  }

  const existingAppUser = await prisma.user.findUnique({ where: { email } });
  if (existingAppUser) {
    redirect(`/sign-up?error=${encodeURIComponent("This email already belongs to an account. Please sign in.")}`);
  }

  const joiningProject =
    projectMode === "CREATE"
      ? null
      : await prisma.project.findUnique({ where: { code: projectCode } });
  if (projectMode !== "CREATE" && !joiningProject) {
    redirect(`/sign-up?error=${encodeURIComponent("Project number not found. Check it and try again.")}`);
  }

  let uid:string;
  try {
    const account=await firebaseRequest('signUp',{email,password});
    uid=account.localId;
    await firebaseRequest('sendOobCode',{requestType:'VERIFY_EMAIL',idToken:account.idToken});
  }catch{
    redirect('/sign-up?error=Could+not+register.+Try+signing+in+or+resetting+your+password.');
  }
  let createdProjectCode = "";
  try {
    const project = joiningProject ?? (await createProject(projectName));
    createdProjectCode = joiningProject ? "" : project.code;
    await prisma.user.create({
      data: {
        id: uid,
        email,
        projectId: project.id,
        role: joiningProject ? "STAFF" : "ADMIN",
        isActive: !joiningProject
      }
    });
  } catch {
    redirect(
      `/sign-up?error=${encodeURIComponent("Account could not be created. Please try again in a moment.")}`
    );
  }
  const message =
    projectMode === "CREATE"
      ? `Project created. Your project number is ${createdProjectCode}. Keep it safe and share it with your team. Check your email to confirm your account.`
      : "Account created. Check your email, then wait for a project admin to approve access.";
  redirect(`/sign-in?message=${encodeURIComponent(message)}`);
}

export async function joinProjectAfterOAuth(formData: FormData) {
  const data={user:await currentUser()};
  const email = data.user?.email?.trim().toLowerCase();
  if (!data.user || !email) redirect("/sign-in");

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) redirect("/dashboard");

  const projectMode = String(formData.get("projectMode") ?? "JOIN");
  const projectName = String(formData.get("projectName") ?? "").trim();
  const projectCode = normalizeProjectCode(String(formData.get("projectCode") ?? ""));

  if (projectMode === "CREATE") {
    if (projectName.length < 2) {
      redirect(`/join-project?error=${encodeURIComponent("Please enter your business or project name.")}`);
    }
    const project = await createProject(projectName);
    await prisma.user.create({
      data: { id: data.user.id, email, projectId: project.id, role: "ADMIN", isActive: true }
    });
    redirect("/dashboard");
  }

  const project = await prisma.project.findUnique({ where: { code: projectCode } });
  if (!project) {
    redirect(`/join-project?error=${encodeURIComponent("Project number not found. Check it and try again.")}`);
  }

  await prisma.user.create({
    data: { id: data.user.id, email, projectId: project.id, role: "STAFF", isActive: false }
  });
  clearSession();
  redirect(`/sign-in?message=${encodeURIComponent("Request sent. A project admin must approve your access.")}`);
}

export async function sendPasswordReset(formData: FormData) {
  const email = String(formData.get("email") ?? "");
  if(!await ready())redirect('/sign-in');
  await firebaseRequest('sendOobCode',{requestType:'PASSWORD_RESET',email}).catch(()=>null);
  redirect('/forgot-password?message=If+registered,+check+your+email+for+a+reset+link.');
}
