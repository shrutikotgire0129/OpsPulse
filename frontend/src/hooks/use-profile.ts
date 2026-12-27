"use client";

import { useMutation } from "@tanstack/react-query";

import { apiRequest } from "@/lib/api";

export interface UserProfile {
  id: string;
  name: string;
  email: string;
}

export interface UpdateProfileInput {
  name: string;
}

export function useUpdateProfile() {
  return useMutation({
    mutationFn: (input: UpdateProfileInput) =>
      apiRequest<UserProfile>("/api/v1/auth/profile", {
        method: "PATCH",
        body: input,
      }),
  });
}
