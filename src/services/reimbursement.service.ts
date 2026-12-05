import { Injectable } from '@angular/core';
import { HttpClient, HttpParams, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { 
    ReimbursementLimit, 
    ReimbursementRequest, 
    PaymentOrder, 
    PaymentOrderFilters, 
    PaymentMethod, 
    PaymentOrderStatus
} from '../app/model/reimbursement.model';

@Injectable({
  providedIn: 'root'
})
export class ReimbursementService {

  private baseUrl = 'http://localhost:8888/api/admin/reimbursements';

  constructor(private http: HttpClient) {}

  // =====================
  // UTILS - Récupération du token
  // =====================
  private getToken(): string {
    return localStorage.getItem('kc_token') || '';
  }

  private getEmployeeId(): string {
    return localStorage.getItem('employeeId') || '';
  }

  private getHeaders() {
    return {
      headers: {
        'Authorization': `Bearer ${this.getToken()}`
      }
    };
  }

  private getHeadersWithEmployeeId() {
    const token = this.getToken();
    const employeeId = this.getEmployeeId();
    let headers = new HttpHeaders({
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    });
    if (employeeId) {
      headers = headers.set('X-Employee-Id', employeeId);
    }
    return { headers };
  }

  // Pour les requêtes avec FormData (pas de Content-Type)
  private getHeadersForFormData() {
    const token = this.getToken();
    const employeeId = this.getEmployeeId();
    let headers = new HttpHeaders({
      'Authorization': `Bearer ${token}`
    });
    if (employeeId) {
      headers = headers.set('X-Employee-Id', employeeId);
    }
    return { headers };
  }

  // =====================
  // MÉTHODES PRINCIPALES
  // =====================

  // Récupérer les limites pour une note
  getReimbursementLimits(expenseNoteId: number): Observable<Record<number, ReimbursementLimit>> {
    return this.http.get<Record<number, ReimbursementLimit>>(
      `${this.baseUrl}/limits/${expenseNoteId}`,
      this.getHeadersWithEmployeeId()
    );
  }

  // Créer un ordre de paiement
  createPaymentOrder(request: ReimbursementRequest): Observable<PaymentOrder> {
    return this.http.post<PaymentOrder>(
      `${this.baseUrl}/create-order`,
      request,
      this.getHeadersWithEmployeeId()
    );
  }

  // Récupérer les ordres en attente
  getPendingOrders(): Observable<PaymentOrder[]> {
    return this.http.get<PaymentOrder[]>(
      `${this.baseUrl}/pending-orders`,
      this.getHeadersWithEmployeeId()
    );
  }

  // Récupérer tous les ordres (avec filtre optionnel)
  getAllOrders(filters?: PaymentOrderFilters): Observable<PaymentOrder[]> {
    let params = new HttpParams();

    if (filters?.status) {
      params = params.set('status', filters.status);
    }
    if (filters?.startDate) {
      params = params.set('startDate', filters.startDate);
    }
    if (filters?.endDate) {
      params = params.set('endDate', filters.endDate);
    }

    return this.http.get<PaymentOrder[]>(
      `${this.baseUrl}/orders`,
      { 
        params,
        ...this.getHeadersWithEmployeeId()
      }
    );
  }

  // Récupérer un ordre par ID
  getOrderById(orderId: number): Observable<PaymentOrder> {
    return this.http.get<PaymentOrder>(
      `${this.baseUrl}/order/${orderId}`,
      this.getHeadersWithEmployeeId()
    );
  }

  // Confirmer le paiement
  confirmPayment(orderId: number, method: PaymentMethod, reference?: string): Observable<PaymentOrder> {
    let params = new HttpParams()
      .set('method', method);

    if (reference) {
      params = params.set('reference', reference);
    }

    return this.http.post<PaymentOrder>(
      `${this.baseUrl}/confirm-payment/${orderId}`,
      {},
      { 
        params,
        ...this.getHeadersWithEmployeeId()
      }
    );
  }

  // Télécharger le PDF
  downloadPdf(orderId: number): Observable<Blob> {
    const token = this.getToken();
    const employeeId = this.getEmployeeId();
    let headers = new HttpHeaders({
      'Authorization': `Bearer ${token}`
    });
    if (employeeId) {
      headers = headers.set('X-Employee-Id', employeeId);
    }

    return this.http.get(
      `${this.baseUrl}/pdf/${orderId}`,
      { 
        responseType: 'blob',
        headers: headers
      }
    );
  }

  // Vérifier si une note a déjà un ordre
  checkPaymentOrderExists(
    expenseNoteId: number
  ): Observable<{ exists: boolean; orderId?: number; status?: string }> {
    return this.http.get<{ exists: boolean; orderId?: number; status?: string }>(
      `${this.baseUrl}/check/${expenseNoteId}`,
      this.getHeadersWithEmployeeId()
    );
  }

  // =====================
  // MÉTHODES UTILITAIRES
  // =====================

  /**
   * Ouvre un PDF dans un nouvel onglet
   */
  openPdf(orderId: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const token = this.getToken();
      const employeeId = this.getEmployeeId();
      
      if (!token) {
        reject('Token manquant');
        return;
      }

      const url = `${this.baseUrl}/pdf/${orderId}`;
      
      fetch(url, {
        headers: { 
          'Authorization': `Bearer ${token}`,
          'X-Employee-Id': employeeId
        }
      })
      .then(response => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.blob();
      })
      .then(blob => {
        const blobUrl = window.URL.createObjectURL(blob);
        window.open(blobUrl, '_blank');
        setTimeout(() => window.URL.revokeObjectURL(blobUrl), 100);
        resolve();
      })
      .catch(error => {
        console.error('❌ Erreur ouverture PDF:', error);
        reject(error);
      });
    });
  }

  /**
   * Sauvegarde le PDF sur le disque
   */
  savePdf(orderId: number, filename?: string): Observable<Blob> {
    return this.downloadPdf(orderId);
  }

  /**
   * Formate le montant en devise
   */
  formatCurrency(amount: number): string {
    return new Intl.NumberFormat('fr-FR', {
      style: 'currency',
      currency: 'EUR'
    }).format(amount);
  }

  /**
   * Formate la date
   */
  formatDate(dateString?: string): string {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  /**
   * Retourne la classe CSS pour le badge de statut
   */
  getStatusBadgeClass(status: string): string {
    switch (status) {
      case 'EN_ATTENTE':
        return 'bg-yellow-100 text-yellow-800';
      case 'PAYE':
        return 'bg-green-100 text-green-800';
      case 'ANNULE':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  }

  /**
   * Retourne le libellé du statut
   */
  getStatusLabel(status: string): string {
    switch (status) {
      case 'EN_ATTENTE':
        return 'En attente';
      case 'PAYE':
        return 'Payé';
      case 'ANNULE':
        return 'Annulé';
      default:
        return status;
    }
  }
  // À AJOUTER dans votre ReimbursementService

// Récupérer les ordres par employé
getOrdersByEmployee(employeeId: string, filter?: PaymentOrderStatus | 'ALL'): Observable<PaymentOrder[]> {
  let params = new HttpParams();
  
  if (filter && filter !== 'ALL') {
    params = params.set('status', filter);
  }
  
  return this.http.get<PaymentOrder[]>(
    `${this.baseUrl}/employee/${employeeId}`,
    { 
      params,
      ...this.getHeadersWithEmployeeId()
    }
  );
}  getMethodLabel(method?: PaymentMethod): string {
    switch (method) {
      case PaymentMethod.VIREMENT: return 'Virement bancaire';
      case PaymentMethod.ESPECES: return 'Espèces';
      case PaymentMethod.CHEQUE: return 'Chèque';
      default: return 'Non spécifié';
    }
  }
}