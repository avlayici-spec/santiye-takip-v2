import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import prisma from "@/lib/prisma";
import { authConfig } from "./auth.config";
import { verifyPassword, hashPassword } from "@/lib/auth-utils";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: {
        username: {},
        password: {},
      },
      async authorize(credentials) {
        if (!credentials?.username || !credentials?.password) return null;

        const username = (credentials.username as string).trim();
        const password = credentials.password as string;

        let user = await prisma.user.findUnique({
          where: { username },
        });

        // Eğer veritabanı tamamen boşsa (yeni kurulum), ilk giriş yapan hesabı otomatik Admin olarak oluştur
        if (!user) {
          const totalUsers = await prisma.user.count();
          if (totalUsers === 0) {
            user = await prisma.user.create({
              data: {
                name: "Sistem Yöneticisi",
                username,
                password: hashPassword(password),
                jobTitle: "Yönetici",
                isAdmin: true,
                isActive: true,
                permissions: "{}",
                lastLogin: new Date(),
              },
            });
          } else {
            return null;
          }
        } else {
          if (!user.isActive) return null;
          if (!verifyPassword(password, user.password)) return null;

          await prisma.user.update({
            where: { id: user.id },
            data: { lastLogin: new Date() },
          });
        }

        return {
          id: user.id,
          name: user.name,
          email: user.username,
          isAdmin: user.isAdmin,
          permissions: user.permissions,
          username: user.username,
          jobTitle: user.jobTitle,
        };
      },
    }),
  ],
});
