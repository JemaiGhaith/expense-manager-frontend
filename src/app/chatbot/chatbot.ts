// components/chatbot/chatbot.component.ts
import { Component, OnInit, Input, Output, EventEmitter, ViewChild, ElementRef, AfterViewChecked, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ChatbotService, ChatMessage, ChatSession } from '../../services/chatbot.service';
import { AuthService } from '../../services/auth.service';
import { Router, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';

@Component({
  selector: 'app-chatbot',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './chatbot.html',
  styleUrls: ['./chatbot.scss']
})
export class Chatbot implements OnInit, AfterViewChecked, OnDestroy {
  @Input() position: 'bottom-right' | 'bottom-left' = 'bottom-right';
  @Input() autoOpen: boolean = false;
  @Output() messageSent = new EventEmitter<ChatMessage>();
  @Output() chatbotClosed = new EventEmitter<void>();

  @ViewChild('messagesContainer') private messagesContainer!: ElementRef;

  isOpen = false;
  messages: ChatMessage[] = []; // This will be synced from service
  newMessage = '';
  isLoading = false;
  userId = '';
  userRole = 'EMPLOYEE';
  employeeName: string = '';
  currentSession: ChatSession | null = null;

  // Quick questions with categories
  generalQuickQuestions = [
    'Quels sont les plafonds ?',
    'Comment créer une note ?',
    'Mes notes en attente',
    'Règles de remboursement',
    'Aide'
  ];

  contextualQuickQuestions: string[] = [];
  showQuickQuestions: boolean = true;
  suggestionsCollapsed: boolean = false;

  private shouldScroll = true;
  private routerSubscription: any;
  private sessionSubscription: any;
  private messagesSubscription: any; // ✅ NEW: subscribe to shared messages
  private welcomeMessageAdded = false;

  constructor(
    private chatbotService: ChatbotService,
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    // Get user info
    this.employeeName = this.authService.getFullName() || 'Utilisateur';
    this.userId = this.authService.getUserId() || 'unknown';
    
    // Determine role
    if (this.authService.isAdmin()) {
      this.userRole = 'ADMIN';
    } else if (this.authService.hasRole('MANAGER')) {
      this.userRole = 'MANAGER';
    } else {
      this.userRole = 'EMPLOYEE';
    }
    
    // Initialize contextual suggestions
    this.contextualQuickQuestions = [...this.generalQuickQuestions];
    
    // ✅ CRITICAL: Subscribe to shared messages from service
    this.messagesSubscription = this.chatbotService.messages$.subscribe(messages => {
      console.log('📨 Received shared messages:', messages.length);
      this.messages = messages;
      this.shouldScroll = true;
      
      // Check if we need to add welcome message
      if (messages.length === 0 && !this.welcomeMessageAdded && !this.isLoading && this.currentSession) {
        this.addWelcomeMessage();
      }
    });
    
    // Subscribe to session changes
    this.sessionSubscription = this.chatbotService.currentSession$.subscribe(session => {
      const wasSessionNull = this.currentSession === null;
      this.currentSession = session;
      
      if (session) {
        console.log('🔄 Chatbot session active:', session.sessionToken);
        
        // Reset welcome message flag when we get a new session
        if (wasSessionNull) {
          console.log('🔄 New session detected, resetting welcome message flag');
          this.welcomeMessageAdded = false;
          this.showQuickQuestions = true;
          this.suggestionsCollapsed = false;
          this.isLoading = false;
          
          // Add welcome message for new session (if no messages exist)
          setTimeout(() => {
            if (this.messages.length === 0 && !this.welcomeMessageAdded && !this.isLoading) {
              this.addWelcomeMessage();
            }
          }, 100);
        }
      } else {
        // Session is null (user logged out), reset component state
        console.log('🔄 Session cleared, resetting component state');
        this.welcomeMessageAdded = false;
        this.showQuickQuestions = true;
        this.suggestionsCollapsed = false;
        this.isLoading = false;
        // Don't clear messages here - let the service handle it
      }
    });

    // Update context on route changes
    this.routerSubscription = this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe((event: NavigationEnd) => {
      this.updateSessionContext(event.url);
    });
    
    // Update initial context
    this.updateSessionContext(this.router.url);
    
    // Auto-open if configured
    if (this.autoOpen) {
      setTimeout(() => this.toggleChatbot(), 500);
    }
  }

  ngOnDestroy(): void {
    if (this.routerSubscription) {
      this.routerSubscription.unsubscribe();
    }
    if (this.sessionSubscription) {
      this.sessionSubscription.unsubscribe();
    }
    if (this.messagesSubscription) {
      this.messagesSubscription.unsubscribe(); // ✅ Clean up subscription
    }
  }

  private updateSessionContext(currentPage: string): void {
    this.chatbotService.updateSessionContext(currentPage, {
      userRole: this.userRole,
      userId: this.userId
    });
  }

  ngAfterViewChecked() {
    if (this.shouldScroll) {
      this.scrollToBottom();
      this.shouldScroll = false;
    }
  }

  getInitials(): string {
    if (!this.employeeName) return 'U';
    const names = this.employeeName.split(' ');
    if (names.length === 1) return names[0].charAt(0).toUpperCase();
    return (names[0].charAt(0) + names[names.length - 1].charAt(0)).toUpperCase();
  }

  private addWelcomeMessage(): void {
    // Prevent double welcome messages
    if (this.welcomeMessageAdded) return;
    if (this.messages.length > 0) return; // ✅ Don't add if messages already exist
    
    let welcomeMessage = '👋 Bonjour ! Je suis votre assistant Coral.io. ';
    
    switch (this.userRole) {
      case 'ADMIN':
        welcomeMessage += 'Comment puis-je vous aider avec la gestion des notes de frais ?';
        break;
      case 'MANAGER':
        welcomeMessage += 'Je peux vous montrer les notes en attente dans votre département.';
        break;
      default:
        welcomeMessage += 'Comment puis-je vous aider avec vos notes de frais ?';
    }
    
    this.welcomeMessageAdded = true;
    
    // ✅ Add welcome message via service (so it's shared)
    this.chatbotService.addMessage({
      type: 'assistant',
      content: welcomeMessage,
      timestamp: new Date()
    });
  }

  /**
   * Update quick suggestions based on conversation context
   */
  private updateQuickSuggestions(): void {
    const userMessageCount = this.messages.filter(msg => msg.type === 'user').length;
    const lastUserMessage = this.messages.filter(msg => msg.type === 'user').pop();
    
    // Case 1: No interactions yet - show general suggestions
    if (userMessageCount === 0) {
      this.showQuickQuestions = true;
      this.contextualQuickQuestions = [...this.generalQuickQuestions];
      return;
    }
    
    // Case 2: After first interaction - show contextual suggestions
    if (userMessageCount === 1 && lastUserMessage) {
      this.showQuickQuestions = true;
      this.contextualQuickQuestions = this.getContextualSuggestions(lastUserMessage.content);
      return;
    }
    
    // Case 3: After 2+ interactions - hide suggestions (clean interface)
    if (userMessageCount >= 2) {
      this.showQuickQuestions = false;
    }
  }

  /**
   * Generate contextual suggestions based on user's last question
   */
  private getContextualSuggestions(userQuestion: string): string[] {
    const question = userQuestion.toLowerCase();
    
    if (question.includes('plafond') || question.includes('limit') || question.includes('plafonds')) {
      return [
        '💰 Plafonds par catégorie',
        '📈 Plafonds mensuels vs annuels',
        '✏️ Comment modifier un plafond ?'
      ];
    }
    
    if (question.includes('note') || question.includes('créer') || question.includes('ajouter')) {
      return [
        '📸 Ajouter une photo',
        '⏱️ Délais de validation',
        '📋 Voir mes notes soumises'
      ];
    }
    
    if (question.includes('attente') || question.includes('validation') || question.includes('statut')) {
      return [
        '⏰ Délai de traitement',
        '🔍 Comment suivre ma note ?',
        '📢 Relancer un manager'
      ];
    }
    
    if (question.includes('remboursement') || question.includes('rembourser')) {
      return [
        '💶 Délai de remboursement',
        '📊 Comment est-il calculé ?',
        '📈 Suivi de remboursement'
      ];
    }
    
    if (question.includes('aide') || question.includes('help')) {
      return [
        '❓ FAQ',
        '📞 Contacter le support',
        '📚 Guide utilisateur'
      ];
    }
    
    // Default contextual suggestions
    return [
      '💡 Voir mes notes récentes',
      '📊 État de mes demandes',
      '⚡ Actions rapides'
    ];
  }

  /**
   * Check if user has sent any message
   */
  hasUserSentMessage(): boolean {
    return this.messages.some(msg => msg.type === 'user');
  }

  /**
   * Get current quick questions to display
   */
  getCurrentQuickQuestions(): string[] {
    return this.contextualQuickQuestions;
  }

  /**
   * Toggle suggestions collapse (for compact mode)
   */
  toggleSuggestions(): void {
    this.suggestionsCollapsed = !this.suggestionsCollapsed;
  }

  toggleChatbot(): void {
    this.isOpen = !this.isOpen;
    if (!this.isOpen) {
      this.chatbotClosed.emit();
    }
  }

  sendMessage(): void {
    if (!this.newMessage.trim() || this.isLoading) return;

    const userMessageText = this.newMessage.trim();
    this.newMessage = '';
    this.isLoading = true;
    this.shouldScroll = true;

    // ✅ Add user message via service (so it's shared)
    const userMsg: ChatMessage = {
      type: 'user',
      content: userMessageText,
      timestamp: new Date()
    };
    
    this.chatbotService.addMessage(userMsg);
    this.messageSent.emit(userMsg);

    // Call service to get response
    this.chatbotService.sendMessage(userMessageText, this.userId, this.userRole).subscribe({
      next: (response) => {
        // ✅ Add assistant response via service (so it's shared)
        const assistantMsg: ChatMessage = {
          type: 'assistant',
          content: response.answer,
          timestamp: new Date()
        };
        this.chatbotService.addMessage(assistantMsg);
        this.isLoading = false;
        this.shouldScroll = true;
        
        // Update quick suggestions based on new message
        this.updateQuickSuggestions();
        
        if (response.sessionId && this.currentSession?.sessionToken !== response.sessionId) {
          console.log('🔄 Session updated:', response.sessionId);
        }
      },
      error: (error) => {
        console.error('Erreur chatbot:', error);
        let errorMessage = '❌ Désolé, une erreur est survenue.';
        
        if (error.message?.includes('Session expired')) {
          errorMessage = '🔒 Votre session a expiré. Rafraîchissez la page pour vous reconnecter.';
        } else if (error.status === 401) {
          errorMessage = '🔒 Votre session a expiré. Veuillez vous reconnecter.';
        }
        
        // ✅ Add error message via service
        const errorMsg: ChatMessage = {
          type: 'assistant',
          content: errorMessage,
          timestamp: new Date()
        };
        this.chatbotService.addMessage(errorMsg);
        this.isLoading = false;
        this.shouldScroll = true;
      }
    });
  }

  sendQuickQuestion(question: string): void {
    this.newMessage = question;
    this.sendMessage();
  }

  private scrollToBottom(): void {
    try {
      if (this.messagesContainer && this.messagesContainer.nativeElement) {
        this.messagesContainer.nativeElement.scrollTop = 
          this.messagesContainer.nativeElement.scrollHeight;
      }
    } catch(err) { }
  }

  formatTime(date: Date): string {
    return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  }

  getMessageClass(type: string): string {
    return type === 'user' ? 'user-message' : 'assistant-message';
  }

  testCloseSession(): void {
    console.log('🔧 TEST: Forcing session close');
    this.welcomeMessageAdded = false;
    this.showQuickQuestions = true;
    this.suggestionsCollapsed = false;
    this.isLoading = false;
    this.chatbotService.closeSession();
    
    setTimeout(() => {
      window.location.reload();
    }, 1000);
  }
}