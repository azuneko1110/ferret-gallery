/// <reference types="@sveltejs/kit" />

declare global {
  namespace App {
    interface Locals {
      user: { id: string; email: string; username: string } | null;
      role: 'user' | 'admin' | null;
    }
    // interface Error {}
    // interface PageData {}
    // interface PageState {}
    // interface Platform {}
  }
}

export {};
