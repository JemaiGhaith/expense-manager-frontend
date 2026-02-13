import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import {  ExpenseLine, Project } from '../app/add-note/add-note';
import { Category, ExpenseNote } from '../app/model/expense-note.model';

@Injectable({
  providedIn: 'root'
})
export class ExpenseApiService {

  private readonly BASE_URL = 'http://localhost:8888/api';
  private readonly PDF_URL = 'http://localhost:8082/api';

  constructor(private http: HttpClient) { }

  // =====================
  // PROJECTS
  // =====================
  getProjects(): Observable<Project[]> {
    const token = localStorage.getItem('kc_token'); // get the token
    return this.http.get<any[]>(
      `${this.BASE_URL}/projects`,
      {
        headers: {
          Authorization: `Bearer ${token || ''}` // include token
        }
      }
    );
  }



  getProjectById(id: number): Observable<Project> {
    const token = localStorage.getItem('kc_token');

    return this.http.get<Project>(
      `${this.BASE_URL}/projects/${id}`,
      {
        headers: {
          Authorization: `Bearer ${token || ''}`
        }
      }
    );
  }


  // =====================
  // CATEGORIES
  // =====================
  getCategories(): Observable<Category[]> {
    const token = localStorage.getItem('kc_token'); // get the token
    return this.http.get<any[]>(
      `${this.BASE_URL}/categories`,
      {
        headers: {
          Authorization: `Bearer ${token || ''}` // include token
        }
      }
    );
  }

  getCategoryById(id: number): Observable<Category> {
    const token = localStorage.getItem('kc_token');

    return this.http.get<Project>(
      `${this.BASE_URL}/categories/${id}`,
      {
        headers: {
          Authorization: `Bearer ${token || ''}`
        }
      }
    );
  }

 
  // =====================
  // EXPENSE NOTE (PLUS TARD)
  // =====================

submitExpenseNote(payload: any): Observable<any> {
    console.log('format envoyéééé !!!!!!',payload);

  return this.http.post(`${this.BASE_URL}/expenses`, payload, {
    headers: { 'Content-Type': 'application/json' }
  });
}

  // expense-api.service.ts
  getNotesByEmployee(employeeId: string) {
    const token = localStorage.getItem('kc_token'); // get the token

    return this.http.get<any[]>(
      `http://localhost:8888/api/expenses/employee/${employeeId}`,
      {
        headers: {
          Authorization: `Bearer ${token || ''}` // include token
        }
      }
    );
  }

  getAllExpenseNotes(): Observable<ExpenseNote[]> {
    const token = localStorage.getItem('kc_token'); // get the token
    return this.http.get<any[]>(
      `${this.BASE_URL}/expenses`,
      {
        headers: {
          Authorization: `Bearer ${token || ''}` // include token
        }
      }
    );
  }
getExpenseLines(noteId: number) {
  return this.http.get<any[]>(
    `http://localhost:8888/api/expenses/${noteId}/lines`
  );
}
  submitExpenseNoteWithFiles(formData: FormData): Observable<any> {
    console.log('Envoi FormData à:', `${this.BASE_URL}/expenses/upload`);
    
    // CORRECTION: Le bon endpoint est /expenses/upload (pas /upload)
    return this.http.post(`${this.BASE_URL}/expenses/upload`, formData, {
      reportProgress: true,
      observe: 'body',
      responseType: 'json'
    });
  }
// Dans expense-api.service.ts
 // =====================
  // GESTION DES FICHIERS - LOGIQUE COMPLÈTE
  // =====================

  /**
   * Télécharge un fichier et retourne le Blob
   */
  downloadFile(employeeId: number | string, filename: string): Observable<Blob> {
    const token = localStorage.getItem('kc_token');
    return this.http.get(
      `${this.BASE_URL}/expenses/files/${employeeId}/${filename}`,
      { 
        responseType: 'blob',
        headers: { Authorization: `Bearer ${token || ''}` }
      }
    );
  }

  /**
   * Prépare l'URL pour prévisualisation (PDF/images)
   */
  getPreviewUrl(employeeId: string, filename: string): string {
    const encodedEmployeeId = encodeURIComponent(employeeId);
    const encodedFilename = encodeURIComponent(filename);
    return `${this.BASE_URL}/expenses/files/${encodedEmployeeId}/${encodedFilename}`;
  }

  /**
   * Extrait le nom du fichier depuis un chemin
   */
  getFileName(filePath: string): string {
    if (!filePath) return '';
    const parts = filePath.split(/[\/\\]/);
    return parts[parts.length - 1];
  }

  /**
   * Vérifie si le fichier est visualisable (PDF, images)
   */
  isPreviewable(filename: string): boolean {
    return /\.(pdf|jpg|jpeg|png)$/i.test(filename);
  }
openFile(employeeId: string, filename: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const token = localStorage.getItem('kc_token');
    
    if (!token) {
      reject('Token manquant');
      return;
    }

    const url = this.getPreviewUrl(employeeId, filename);
    
    fetch(url, {
      headers: { 'Authorization': `Bearer ${token}` }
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
      console.error('❌ Erreur ouverture fichier:', error);
      reject(error);
    });
  });
}
// expense-api.service.ts
getTotalSpentByDate(employeeId: string, date: string): Observable<number> {
  const token = localStorage.getItem('kc_token');
  return this.http.get<number>(
    `${this.BASE_URL}/expenses/total?employeeId=${employeeId}&date=${date}`,
    {
      headers: {
        Authorization: `Bearer ${token || ''}`
      }
    }
  );
}
// À AJOUTER dans expense-api.service.ts
getProjectsByDepartment(departmentId: number): Observable<Project[]> {
  const token = localStorage.getItem('kc_token');
  return this.http.get<any[]>(
    `${this.BASE_URL}/projects/by-department/${departmentId}`,
    {
      headers: {
        Authorization: `Bearer ${token || ''}`
      }
    }
  );
}

getExpenseNoteLines(noteId: number): Observable<ExpenseLine[]> {
  return this.http.get<ExpenseLine[]>(`${this.BASE_URL}/expenses/${noteId}/lines`);
}

validateExpenseNote(noteId: number): Observable<ExpenseNote> {
  return this.http.put<ExpenseNote>(`${this.BASE_URL}/expenses/validate/${noteId}`, {});
}

refuseExpenseNote(noteId: number, comment: string): Observable<ExpenseNote> {
  return this.http.put<ExpenseNote>(`${this.BASE_URL}/expenses/refuse/${noteId}?comment=${encodeURIComponent(comment)}`, {});
}
}
