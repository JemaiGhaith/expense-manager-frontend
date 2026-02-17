import { Component, EventEmitter, Input, Output, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-success-modal',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="modal-overlay" (click)="onClose()">
      <div class="modal-container" (click)="$event.stopPropagation()">
        
        <!-- Header -->
        <div class="modal-header">
          <div class="success-icon">
            <i class="feather" [ngClass]="emailSent ? 'icon-check-circle' : 'icon-user-plus'"></i>
          </div>
          <button class="btn-close" (click)="onClose()">
            <i class="feather icon-x"></i>
          </button>
        </div>

        <!-- Body -->
        <div class="modal-body">
          <h2 [ngClass]="{'text-success': !emailError, 'text-danger': emailError}">
            {{ emailError ? 'Erreur' : 'Succès !' }}
          </h2>
          
          <p class="message">{{ getMessage() }}</p>
          
          <div class="user-info" *ngIf="userData">
            <div class="info-item">
              <span class="info-label">Nom d'utilisateur</span>
              <span class="info-value">{{ userData.username }}</span>
            </div>
            <div class="info-item">
              <span class="info-label">Email</span>
              <span class="info-value">{{ userData.email }}</span>
            </div>
          </div>

          <!-- État: Envoi en cours -->
          <div class="info-box sending-box" *ngIf="sending && !emailSent && !emailError">
            <div class="spinner-border spinner-border-sm me-2" role="status"></div>
            <p>Envoi de l'email en cours...</p>
          </div>

          <!-- État: Email non envoyé -->
          <div class="warning-box" *ngIf="!sending && !emailSent && !emailError">
            <i class="feather icon-info"></i>
            <p>Les identifiants n'ont pas encore été envoyés à l'utilisateur.</p>
          </div>

          <!-- État: Email envoyé avec succès -->
          <div class="success-box" *ngIf="emailSent && !emailError">
            <i class="feather icon-check-circle"></i>
            <div>
              <p class="mb-1"><strong>✅ Email envoyé avec succès !</strong></p>
              <p class="small mb-0">Les identifiants ont été envoyés à {{ userData?.email }}</p>
            </div>
          </div>

          <!-- État: Erreur d'envoi -->
          <div class="error-box" *ngIf="emailError">
            <i class="feather icon-alert-triangle"></i>
            <div>
              <p class="mb-1"><strong>❌ Erreur lors de l'envoi</strong></p>
              <p class="small mb-0">{{ emailErrorMessage || 'Veuillez réessayer' }}</p>
            </div>
          </div>

          <!-- Timer de fermeture automatique -->
          <div class="timer-info" *ngIf="emailSent && !emailError">
            <small class="text-muted">
              Fermeture automatique dans {{ countdown }} secondes...
            </small>
          </div>
        </div>

        <!-- Footer -->
        <div class="modal-footer">
          <button class="btn btn-secondary" (click)="onClose()" [disabled]="sending">
            <i class="feather icon-x me-2"></i>Fermer
          </button>
          
          <!-- Bouton d'envoi (visible seulement si email non envoyé et pas d'erreur) -->
          <button class="btn btn-primary" 
                  *ngIf="!emailSent && !emailError"
                  (click)="onSendEmail()" 
                  [disabled]="sending">
            <span *ngIf="sending">
              <span class="spinner-border spinner-border-sm me-2"></span>
              Envoi en cours...
            </span>
            <span *ngIf="!sending">
              <i class="feather icon-send me-2"></i>
              Envoyer les coordonnées
            </span>
          </button>

          <!-- Bouton réessayer (en cas d'erreur) -->
          <button class="btn btn-warning" 
                  *ngIf="emailError && !emailSent"
                  (click)="onRetry()" 
                  [disabled]="sending">
            <span *ngIf="sending">
              <span class="spinner-border spinner-border-sm me-2"></span>
              Réessai...
            </span>
            <span *ngIf="!sending">
              <i class="feather icon-refresh-cw me-2"></i>
              Réessayer
            </span>
          </button>

          <!-- Bouton déjà envoyé (désactivé) -->
          <button class="btn btn-success" 
                  *ngIf="emailSent && !emailError"
                  disabled>
            <i class="feather icon-check me-2"></i>
            Email envoyé
          </button>
        </div>

      </div>
    </div>
  `,
  styles: [`
    .modal-overlay {
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: rgba(0, 0, 0, 0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 10000;
      backdrop-filter: blur(3px);
      animation: fadeIn 0.2s ease;
    }

    .modal-container {
      width: 500px;
      max-width: 90%;
      background: white;
      border-radius: 16px;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
      overflow: hidden;
      animation: slideIn 0.3s ease;
    }

    // ==================== STYLES CORRIGÉS ====================
.modal-header {
  padding: 1.5rem 1.5rem 0;
  display: flex;
  flex-direction: column;  // ✅ Changé de 'row' à 'column'
  align-items: center;      // ✅ Centre horizontalement
  position: relative;       // ✅ Pour positionner le bouton close

  .success-icon {
    width: 60px;
    height: 60px;
    background: linear-gradient(135deg, #28a745, #20c997);
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    margin: 2 auto 1rem auto;  // ✅ Centre avec marge en bas

    i {
      font-size: 2rem;
      color: white;
    }
  }

  .btn-close {
    position: absolute;      // ✅ Position absolue
    top: 1rem;              // ✅ Distance du haut
    right: 1rem;            // ✅ Distance de la droite
    background: transparent;
    border: none;
    font-size: 1.2rem;
    cursor: pointer;
    color: #6c757d;
    padding: 0.5rem;
    z-index: 10;            // ✅ S'assure que le bouton est au-dessus

    &:hover {
      color: #dc3545;
    }
  }
}
    .modal-body {
      padding: 1.5rem;
      text-align: center;

      h2 {
        font-size: 1.5rem;
        font-weight: 600;
        margin: 1rem 0 0.5rem;
        
        &.text-success {
          color: #28a745;
        }
        
        &.text-danger {
          color: #dc3545;
        }
      }

      .message {
        color: #6c757d;
        margin-bottom: 1.5rem;
      }

      .user-info {
        background: #f8f9fa;
        border-radius: 10px;
        padding: 1rem;
        margin: 1.5rem 0;
        text-align: left;

        .info-item {
          display: flex;
          justify-content: space-between;
          padding: 0.5rem 0;
          border-bottom: 1px solid #dee2e6;

          &:last-child {
            border-bottom: none;
          }

          .info-label {
            color: #6c757d;
            font-size: 0.9rem;
          }

          .info-value {
            font-weight: 600;
            color: #2c3e50;
            font-family: monospace;
          }
        }
      }

      .warning-box {
        background: #fff3cd;
        border: 1px solid #ffeeba;
        border-radius: 8px;
        padding: 1rem;
        margin: 1rem 0;
        display: flex;
        align-items: center;
        gap: 0.75rem;

        i {
          color: #856404;
          font-size: 1.2rem;
        }

        p {
          color: #856404;
          margin: 0;
          font-size: 0.9rem;
        }
      }

      .success-box {
        background: #d4edda;
        border: 1px solid #c3e6cb;
        border-radius: 8px;
        padding: 1rem;
        margin: 1rem 0;
        display: flex;
        align-items: flex-start;
        gap: 0.75rem;
        text-align: left;

        i {
          color: #155724;
          font-size: 1.2rem;
          margin-top: 0.2rem;
        }

        p {
          color: #155724;
          margin: 0;
          
          &.small {
            font-size: 0.85rem;
            opacity: 0.9;
          }
        }
      }

      .error-box {
        background: #f8d7da;
        border: 1px solid #f5c6cb;
        border-radius: 8px;
        padding: 1rem;
        margin: 1rem 0;
        display: flex;
        align-items: flex-start;
        gap: 0.75rem;
        text-align: left;

        i {
          color: #721c24;
          font-size: 1.2rem;
          margin-top: 0.2rem;
        }

        p {
          color: #721c24;
          margin: 0;
          
          &.small {
            font-size: 0.85rem;
            opacity: 0.9;
          }
        }
      }

      .sending-box {
        background: #cce5ff;
        border: 1px solid #b8daff;
        border-radius: 8px;
        padding: 1rem;
        margin: 1rem 0;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 0.75rem;

        p {
          color: #004085;
          margin: 0;
        }
      }

      .timer-info {
        margin-top: 1rem;
        padding-top: 0.5rem;
        border-top: 1px dashed #dee2e6;
      }
    }

    .modal-footer {
      padding: 1rem 1.5rem 1.5rem;
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;

      .btn {
        padding: 0.6rem 1.2rem;
        border-radius: 8px;
        font-size: 0.9rem;
        font-weight: 500;
        cursor: pointer;
        border: none;
        display: inline-flex;
        align-items: center;
        transition: all 0.2s ease;

        i {
          font-size: 1rem;
        }

        &.btn-secondary {
          background: #e9ecef;
          color: #495057;

          &:hover:not(:disabled) {
            background: #dee2e6;
          }
        }

        &.btn-primary {
          background: linear-gradient(135deg, #2c3e50, #34495e);
          color: white;

          &:hover:not(:disabled) {
            transform: translateY(-1px);
            box-shadow: 0 4px 12px rgba(44,62,80,0.2);
          }

          &:disabled {
            opacity: 0.6;
            cursor: not-allowed;
          }
        }

        &.btn-warning {
          background: #ffc107;
          color: #212529;

          &:hover:not(:disabled) {
            background: #e0a800;
          }

          &:disabled {
            opacity: 0.6;
          }
        }

        &.btn-success {
          background: #28a745;
          color: white;
          opacity: 0.8;
          cursor: default;
        }
      }
    }

    @keyframes fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }

    @keyframes slideIn {
      from {
        opacity: 0;
        transform: translateY(-20px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }
  `]
})
export class SuccessModalComponent implements OnInit, OnDestroy {
  @Input() message: string = '';
  @Input() userData: any = null;
  @Output() close = new EventEmitter<void>();
  @Output() sendEmail = new EventEmitter<any>();

  sending = false;
  emailSent = false;
  emailError = false;
  emailErrorMessage = '';
  
  countdown = 15;
  private countdownInterval: any;

  ngOnInit(): void {
    // Initialisation
  }

  ngOnDestroy(): void {
    this.clearCountdown();
  }

  getMessage(): string {
    if (this.emailError) {
      return "L'utilisateur a été créé mais l'email n'a pas pu être envoyé.";
    }
    if (this.emailSent) {
      return "Les identifiants ont été envoyés avec succès à l'utilisateur.";
    }
    return this.message;
  }

  onClose(): void {
    this.clearCountdown();
    this.close.emit();
  }

  onSendEmail(): void {
    this.sending = true;
    this.emailError = false;
    this.emailErrorMessage = '';
    this.sendEmail.emit(this.userData);
  }

  onRetry(): void {
    this.onSendEmail();
  }

  onEmailSent(): void {
    this.sending = false;
    this.emailSent = true;
    this.emailError = false;
    
    // Démarrer le compte à rebours
    this.startCountdown();
  }

  onEmailError(errorMessage?: string): void {
    this.sending = false;
    this.emailSent = false;
    this.emailError = true;
    this.emailErrorMessage = errorMessage || 'Erreur lors de l\'envoi de l\'email';
    
    // Arrêter tout compte à rebours existant
    this.clearCountdown();
  }

  private startCountdown(): void {
    this.countdown = 15;
    this.countdownInterval = setInterval(() => {
      this.countdown--;
      if (this.countdown <= 0) {
        this.clearCountdown();
        this.onClose();
      }
    }, 1000);
  }

  private clearCountdown(): void {
    if (this.countdownInterval) {
      clearInterval(this.countdownInterval);
      this.countdownInterval = null;
    }
  }
}