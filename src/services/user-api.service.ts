import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

export interface UserDto {
  firstName: string;
  lastName: string;
  username: string;
  email: string;
}

@Injectable({ providedIn: 'root' })
export class UserApiService {
  private baseUrl = 'http://localhost:8888/api/users';

  constructor(private http: HttpClient) {}

  getUserById(id: string): Observable<UserDto> {
    const token = localStorage.getItem('kc_token'); // get the token
    return this.http.get<UserDto>(`${this.baseUrl}/${id}`,
      {
        headers: {
          Authorization: `Bearer ${token || ''}` // include token
        }
      });
  }
  getAllUsers(): Observable<UserDto[]> {
    const token = localStorage.getItem('kc_token'); // get the token
  return this.http.get<any[]>(`${this.baseUrl}`,
      {
        headers: {
          Authorization: `Bearer ${token || ''}` // include token
        }
      });
}
}
