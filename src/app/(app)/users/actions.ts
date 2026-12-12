"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { identity } from "@/lib/firebase/admin";

export async function createUser(prevState: { message?: string }, formData: FormData) {
  const { appUser } = await requireAdmin();

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const role = String(formData.get("role") ?? "STAFF").toUpperCase();
  const password = String(formData.get("password") ?? "").trim();

  if (!email || !password) {
    return { message: "Email and password are required." };
  }

  if(await prisma.user.findUnique({where:{email}}))return {message:'Email already registered.'};
  const account=await identity.createUser({email,password,emailVerified:true}).catch(()=>null);
  if(!account)return {message:'Could not create account.'};
  try{
    await prisma.user.create({data:{id:account.uid,email,projectId:appUser.projectId,role:role==='ADMIN'?'ADMIN':'STAFF',isActive:true}});
  }catch{await identity.deleteUser(account.uid);return {message:'Could not save account.'}}
  revalidatePath("/users");
  return { message: "User created." };
}

export async function toggleUserActive(formData: FormData) {
  const { appUser } = await requireAdmin();

  const userId = String(formData.get("userId") ?? "");
  const isActive = String(formData.get("isActive") ?? "false") === "true";

  if (!userId) return;

  await prisma.user.updateMany({
    where: { id: userId, projectId: appUser.projectId },
    data: { isActive: !isActive }
  });

  revalidatePath("/users");
}

export async function blockUser(formData: FormData) {
  const { appUser } = await requireAdmin();

  const userId = String(formData.get("userId") ?? "");
  if (!userId) return;

  if (userId === appUser.id) return;

  await prisma.user.updateMany({
    where: { id: userId, projectId: appUser.projectId },
    data: { isActive: false }
  });

  revalidatePath("/users");
}

export async function removeUser(formData: FormData) {
  const { appUser } = await requireAdmin();

  const userId = String(formData.get("userId") ?? "");
  if (!userId) redirect("/users?error=Invalid+user");
  if (userId === appUser.id) redirect("/users?error=You+cannot+remove+your+own+account");

  try {
    const user = await prisma.user.findFirst({
      where: { id: userId, projectId: appUser.projectId }
    });
    if (!user) redirect("/users?error=User+not+found");

    await prisma.$transaction(async tx=>Promise.all([
      tx.stockMovement.updateMany({
        where: { userId },
        data: { userId: null }
      }),
      tx.orderNeed.updateMany({
        where: { userId },
        data: { userId: null }
      }),
      tx.pushSubscription.updateMany({
        where: { userId },
        data: { userId: null }
      }),
      tx.auditLog.updateMany({
        where: { userId },
        data: { userId: null }
      }),
      tx.user.delete({ where: { id: userId } })
    ]));


    await identity.deleteUser(userId).catch(() => null);

    revalidatePath("/users");
    redirect("/users?message=User+removed");
  } catch {
    redirect("/users?error=Could+not+remove+user");
  }
}

export async function approveUser(formData: FormData) {
  const { appUser } = await requireAdmin();

  const userId = String(formData.get("userId") ?? "");
  if (!userId) return;

  await prisma.user.updateMany({
    where: { id: userId, projectId: appUser.projectId },
    data: { isActive: true }
  });

  revalidatePath("/users");
}

export async function updateUserRole(formData: FormData) {
  const { appUser } = await requireAdmin();

  const userId = String(formData.get("userId") ?? "");
  const role = String(formData.get("role") ?? "STAFF").toUpperCase();
  if (!userId) return;

  await prisma.user.updateMany({
    where: { id: userId, projectId: appUser.projectId },
    data: { role: role === "ADMIN" ? "ADMIN" : "STAFF" }
  });

  revalidatePath("/users");
}
