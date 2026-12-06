import { Injectable, signal, computed } from '@angular/core';

export interface Notification {
  id: string;
  type: 'rejected' | 'pending' | 'approved' | 'reimbursed' | 'missing_docs';
  title: string;
  message: string;
  time: string;
  read: boolean;
  icon: string;
  createdAt: Date;
  employeeId: string;
}

// ✅ NOUVELLE INTERFACE POUR LES NOTIFICATIONS DE DÉCISION
export interface DecisionNotification {
  id: string;
  type: 'decision';
  decisionType: 'rejected' | 'approved' | 'reimbursed' | 'cancelled';
  title: string;
  message: string;
  details: {
    noteId: number;
    noteReference: string;
    amount: number;
    reason?: string;
    decisionBy: string;
    decisionDate: Date;
  };
  read: boolean;
  icon: string;
  createdAt: Date;
  employeeId: string;
}

// ✅ Garder le typage interne mais exporter l'interface originale
// Le store interne utilise un type plus large
type InternalNotification = Notification | DecisionNotification;

@Injectable({
  providedIn: 'root'
})
export class NotificationService {
  // ✅ Store interne avec type union
  private notifications = signal<InternalNotification[]>([]);
  
  // ✅ API publique reste compatible avec l'interface Notification existante
  // Computed signals for reactive updates
  unreadCount = computed(() => 
    this.notifications().filter(n => !n.read).length
  );
  
  allNotifications = computed(() => this.notifications());
  
  // Initialize from localStorage if available
  constructor() {
    this.loadFromStorage();
  }
  
  // Generate notifications based on expense notes
  generateExpenseNotifications(notes: any[], employeeId: string): Notification[] {
    const notifications: Omit<Notification, 'id' | 'createdAt'>[] = [];
    
    if (!notes || notes.length === 0) {
      this.clearForEmployee(employeeId);
      return [];
    }
    
    const rejectedCount = notes.filter(n => n.status === 'REFUSEE').length;
    const pendingCount = notes.filter(n => n.status === 'EN_ATTENTE').length;
    const approvedCount = notes.filter(n => n.status === 'VALIDEE').length;
    const reimbursedCount = notes.filter(n => n.status === 'REMBOURSEE').length;
    
    // Add notifications based on status counts
    if (rejectedCount > 0) {
      notifications.push({
        type: 'rejected',
        title: `${rejectedCount} note(s) rejetée(s)`,
        message: 'Veuillez vérifier les commentaires et corriger vos notes',
        time: 'Aujourd\'hui',
        read: false,
        icon: 'bi-exclamation-triangle',
        employeeId
      });
    }
    
    if (pendingCount > 0) {
      notifications.push({
        type: 'pending',
        title: `${pendingCount} note(s) en attente`,
        message: 'En attente de validation par votre manager',
        time: 'Cette semaine',
        read: false,
        icon: 'bi-clock',
        employeeId
      });
    }
    
    if (approvedCount > 0) {
      notifications.push({
        type: 'approved',
        title: `${approvedCount} note(s) validée(s)`,
        message: 'Vos notes ont été validées',
        time: 'Cette semaine',
        read: true,
        icon: 'bi-check-circle',
        employeeId
      });
    }
    
    if (reimbursedCount > 0) {
      notifications.push({
        type: 'reimbursed',
        title: `${reimbursedCount} note(s) remboursée(s)`,
        message: 'Vos notes ont été remboursées',
        time: 'Ce mois',
        read: true,
        icon: 'bi-cash',
        employeeId
      });
    }
    
    // Add missing documents notification
    const notesMissingDocs = notes.filter(note => {
      const lines = (note as any).expenseLines || [];
      return lines.some((line: any) => !line.justificatifPath);
    }).length;
    
    if (notesMissingDocs > 0) {
      notifications.push({
        type: 'missing_docs',
        title: 'Justificatifs manquants',
        message: `${notesMissingDocs} note(s) nécessitent des justificatifs supplémentaires`,
        time: 'Hier',
        read: false,
        icon: 'bi-file-earmark-excel',
        employeeId
      });
    }
    
    // Clear existing notifications for this employee
    this.clearForEmployee(employeeId);
    
    // Add new notifications
    notifications.forEach(notification => {
      this.addNotification(notification);
    });
    
    // Save to storage
    this.saveToStorage();
    
    return this.getNotificationsByEmployee(employeeId);
  }
  
  // ✅ NOUVELLE MÉTHODE : Ajouter une notification de décision (refus/validation)
  addDecisionNotification(params: {
    employeeId: string;
    noteId: number;
    noteReference: string;
    amount: number;
    decisionType: 'rejected' | 'approved' | 'reimbursed' | 'cancelled';
    reason?: string;
    decisionBy: string;
  }): void {
    const titles = {
      rejected: 'Note refusée',
      approved: 'Note validée',
      reimbursed: 'Note remboursée',
      cancelled: 'Note annulée'
    };
    
    const messages = {
      rejected: `La note #${params.noteReference} a été refusée`,
      approved: `La note #${params.noteReference} a été validée`,
      reimbursed: `La note #${params.noteReference} a été remboursée`,
      cancelled: `La note #${params.noteReference} a été annulée`
    };
    
    const icons = {
      rejected: 'bi-x-circle',
      approved: 'bi-check-circle',
      reimbursed: 'bi-cash',
      cancelled: 'bi-slash-circle'
    };
    
    const decisionNotification: DecisionNotification = {
      id: this.generateId(),
      type: 'decision',
      decisionType: params.decisionType,
      title: titles[params.decisionType],
      message: messages[params.decisionType],
      details: {
        noteId: params.noteId,
        noteReference: params.noteReference,
        amount: params.amount,
        reason: params.reason,
        decisionBy: params.decisionBy,
        decisionDate: new Date()
      },
      read: false,
      icon: icons[params.decisionType],
      createdAt: new Date(),
      employeeId: params.employeeId
    };
    
    // ✅ Compatibilité avec le système existant
    const legacyNotification: Notification = {
      id: this.generateId(),
      type: params.decisionType === 'rejected' ? 'rejected' : 
            params.decisionType === 'approved' ? 'approved' : 
            params.decisionType === 'reimbursed' ? 'reimbursed' : 'pending',
      title: titles[params.decisionType],
      message: `${messages[params.decisionType]}${params.reason ? ` : ${params.reason}` : ''}`,
      time: this.getTimeAgo(new Date()),
      read: false,
      icon: icons[params.decisionType],
      createdAt: new Date(),
      employeeId: params.employeeId
    };
    
    // ✅ Ajouter les deux types
    this.notifications.update(current => [
      decisionNotification,
      legacyNotification,
      ...current
    ]);
    
    this.saveToStorage();
  }
  
  // ✅ MODIFIÉ : Retourne Notification[] pour compatibilité
  getNotificationsByEmployee(employeeId: string): Notification[] {
    // Ne retourner que les notifications standards, pas les décisions
    return this.notifications()
      .filter(n => n.type !== 'decision' && n.employeeId === employeeId) as Notification[];
  }
  
  // ✅ NOUVELLE MÉTHODE : Pour récupérer les décisions séparément
  getDecisionNotificationsByEmployee(employeeId: string): DecisionNotification[] {
    return this.notifications()
      .filter(n => n.type === 'decision' && n.employeeId === employeeId) as DecisionNotification[];
  }
  
  // ✅ NOUVELLE MÉTHODE : Récupérer les décisions récentes
  getRecentDecisions(employeeId: string, limit: number = 5): DecisionNotification[] {
    return this.notifications()
      .filter(n => n.type === 'decision' && n.employeeId === employeeId)
      .slice(0, limit) as DecisionNotification[];
  }
  
  // ✅ NOUVELLE MÉTHODE : Récupérer les notifications standards récentes
  getRecentNotifications(employeeId: string, limit: number = 10): Notification[] {
    return this.notifications()
      .filter(n => n.type !== 'decision' && n.employeeId === employeeId)
      .slice(0, limit) as Notification[];
  }
  
  // ✅ MODIFIÉ : Garder la compatibilité
  addNotification(notification: Omit<Notification, 'id' | 'createdAt'>): void {
    const newNotification: Notification = {
      id: this.generateId(),
      createdAt: new Date(),
      ...notification
    };
    
    this.notifications.update(current => [newNotification, ...current]);
    this.saveToStorage();
  }
  
  // Mark notification as read
  markAsRead(notificationId: string): void {
    this.notifications.update(current =>
      current.map(n => n.id === notificationId ? { ...n, read: true } : n)
    );
    this.saveToStorage();
  }
  
  // Mark all as read for a specific employee
  markAllAsRead(employeeId: string): void {
    this.notifications.update(current =>
      current.map(n => n.employeeId === employeeId ? { ...n, read: true } : n)
    );
    this.saveToStorage();
  }
  
  // Remove a notification
  removeNotification(notificationId: string): void {
    this.notifications.update(current =>
      current.filter(n => n.id !== notificationId)
    );
    this.saveToStorage();
  }
  
  // Clear all notifications for a specific employee
  clearForEmployee(employeeId: string): void {
    this.notifications.update(current =>
      current.filter(n => n.employeeId !== employeeId)
    );
    this.saveToStorage();
  }
  
  // Clear all notifications
  clearAll(): void {
    this.notifications.set([]);
    this.saveToStorage();
  }
  
  // Get unread count for a specific employee
  getUnreadCountForEmployee(employeeId: string): number {
    return this.notifications().filter(n => n.employeeId === employeeId && !n.read).length;
  }
  
  // Private helper methods
  private generateId(): string {
    return Math.random().toString(36).substr(2, 9);
  }
  
  private saveToStorage(): void {
    try {
      localStorage.setItem('notifications', JSON.stringify(this.notifications()));
    } catch (e) {
      console.error('Error saving notifications to storage:', e);
    }
  }
  
  private loadFromStorage(): void {
    try {
      const saved = localStorage.getItem('notifications');
      if (saved) {
        const parsed = JSON.parse(saved);
        // Convert string dates back to Date objects
        const notifications = parsed.map((n: any) => {
          const base = {
            ...n,
            createdAt: new Date(n.createdAt)
          };
          
          // Si c'est une décision, convertir aussi decisionDate
          if (n.type === 'decision' && n.details?.decisionDate) {
            return {
              ...base,
              details: { ...n.details, decisionDate: new Date(n.details.decisionDate) }
            } as DecisionNotification;
          }
          
          return base as Notification;
        });
        this.notifications.set(notifications);
      }
    } catch (e) {
      console.error('Error loading notifications from storage:', e);
    }
  }
  
  // Utility method to format time
  getTimeAgo(date: Date): string {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);
    
    if (diffMins < 1) {
      return 'À l\'instant';
    } else if (diffMins < 60) {
      return `Il y a ${diffMins} min`;
    } else if (diffHours < 24) {
      return `Il y a ${diffHours} h`;
    } else if (diffDays === 1) {
      return 'Hier';
    } else if (diffDays < 7) {
      return `Il y a ${diffDays} jours`;
    } else if (diffDays < 30) {
      const weeks = Math.floor(diffDays / 7);
      return `Il y a ${weeks} semaine${weeks > 1 ? 's' : ''}`;
    } else {
      return date.toLocaleDateString('fr-FR');
    }
  }
  
  // Existing methods
  hasMissingDocuments(notes: any[]): boolean {
    if (!notes || notes.length === 0) {
      return false;
    }
    
    // Check if any note has lines without justificatifs
    return notes.some(note => {
      const lines = (note as any).expenseLines || [];
      return lines.some((line: any) => !line.justificatifPath);
    });
  }

  // Also add this method to get the count
  getMissingDocumentsCount(notes: any[]): number {
    if (!notes || notes.length === 0) {
      return 0;
    }
    
    return notes.filter(note => {
      const lines = (note as any).expenseLines || [];
      return lines.some((line: any) => !line.justificatifPath);
    }).length;
  }
}